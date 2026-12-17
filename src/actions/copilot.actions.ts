"use server";
import { z } from "zod";
import prisma from "@/lib/db";
import { handleError } from "@/lib/utils";
import { requireUser } from "./shared";
import {
  getAgentRuntime,
  getAgentRuntimeSettings,
  saveCopilotModelSettings,
} from "@/lib/agent/runtime";
import { copilotModelLabel, resolveCopilotRun } from "@/lib/copilot/model";
import { searchKnowledgeForUser } from "@/lib/retrieval/search";
import { extractJsonObject } from "@/lib/workflows/parse";
import {
  CopilotSuggestion,
  CopilotSuggestionSchema,
  Debrief,
  DebriefSchema,
  MockHistoryItemSchema,
  MockTurn,
  MockTurnSchema,
} from "@/models/copilot.model";
import {
  buildDebriefPrompt,
  buildMockPrompt,
  buildSuggestionPrompt,
} from "@/lib/copilot/prompts";
import { PrepPackSchema } from "@/models/prepPack.model";
import { addStagePrepQuestions } from "./jobStage.actions";
import {
  SttConfigView,
  getSttConfigView,
  saveSttConfig,
} from "@/lib/copilot/settings";
import type { ActionResult } from "@/models/action.model";

const parseJson = (value: string | null): any => {
  if (!value) return null;
  try {
    return JSON.parse(value);
  } catch {
    return null;
  }
};

const loadOwnedContext = async (userId: string, jobId: string, stageId?: string) => {
  const job = await prisma.job.findFirst({
    where: { id: jobId, userId },
    include: { JobTitle: true, Company: true },
  });
  if (!job) throw new Error("Job not found.");

  const jobLabel = `${job.JobTitle?.label ?? "Job"}${
    job.Company?.label ? ` at ${job.Company.label}` : ""
  }`;

  let prepSummary: string | null = null;
  if (stageId) {
    const stage = await prisma.jobStage.findFirst({
      where: { id: stageId, jobId, Job: { userId } },
      select: { prepPack: true },
    });
    const pack = stage?.prepPack ? PrepPackSchema.safeParse(parseJson(stage.prepPack)) : null;
    if (pack?.success) {
      const parts: string[] = [pack.data.summary];
      if (pack.data.focusAreas.length > 0) {
        parts.push(`Focus: ${pack.data.focusAreas.join(", ")}`);
      }
      const starred = pack.data.likelyQuestions
        .filter((question) => question.starStory)
        .map((question) => `${question.question} — ${question.starStory}`);
      if (starred.length > 0) parts.push(`STAR hints:\n${starred.join("\n")}`);
      prepSummary = parts.join("\n");
    }
  }

  return { job, jobLabel, prepSummary };
};

const runModel = async (
  userId: string,
  system: string,
  prompt: string,
): Promise<{ text: string; generatedBy: string }> => {
  const view = await getAgentRuntimeSettings(userId);
  const resolved = resolveCopilotRun(view);
  const runtime = await getAgentRuntime(userId, resolved.runtimeId);

  const result = await runtime.run({
    system,
    prompt,
    model: resolved.model,
    provider: resolved.provider,
  });

  return {
    text: result.text,
    generatedBy: copilotModelLabel(resolved, result.model),
  };
};

const COPILOT_MODEL_SCHEMA = z.object({
  copilotRuntime: z.enum(["", "builtin", "opencode"]),
  copilotModel: z.string().max(200),
});

export const saveCopilotModel = async (input: {
  copilotRuntime: "" | "builtin" | "opencode";
  copilotModel: string;
}): Promise<ActionResult<{ copilotRuntime: string; copilotModel: string }>> => {
  try {
    const user = await requireUser();
    const parsed = COPILOT_MODEL_SCHEMA.parse(input);
    const view = await saveCopilotModelSettings(user.id, parsed);
    return {
      success: true,
      data: {
        copilotRuntime: view.copilotRuntime,
        copilotModel: view.copilotModel,
      },
    };
  } catch (error) {
    return handleError(error, "Failed to save the interview model.");
  }
};

const STT_CONFIG_SCHEMA = z.object({
  provider: z.enum(["local", "openai", "deepgram"]),
  localUrl: z.union([z.string().url(), z.literal("")]),
  language: z.string().max(10).default("auto"),
  // Write-only: omitted or empty keeps the stored Deepgram key.
  deepgramKey: z.string().max(500).optional(),
});

export const getCopilotSttSettings = async (): Promise<
  ActionResult<SttConfigView>
> => {
  try {
    const user = await requireUser();
    return { success: true, data: await getSttConfigView(user.id) };
  } catch (error) {
    return handleError(error, "Failed to load STT settings.");
  }
};

export const saveCopilotSttSettings = async (input: {
  provider: "local" | "openai" | "deepgram";
  localUrl: string;
  language: string;
  deepgramKey?: string;
}): Promise<ActionResult<SttConfigView>> => {
  try {
    const user = await requireUser();
    const parsed = STT_CONFIG_SCHEMA.parse(input);
    return {
      success: true,
      data: await saveSttConfig(user.id, {
        provider: parsed.provider,
        localUrl: parsed.localUrl || "http://127.0.0.1:8080",
        language: parsed.language || "auto",
        deepgramKey: parsed.deepgramKey,
      }),
    };
  } catch (error) {
    return handleError(error, "Failed to save STT settings.");
  }
};

// Live mode: the interviewer said something; suggest how to answer it, using
// retrieval over the candidate's own corpus plus the stage prep pack.
export const suggestAnswer = async (input: {
  jobId: string;
  stageId?: string;
  question: string;
}): Promise<ActionResult<CopilotSuggestion>> => {
  try {
    const user = await requireUser();
    const question = z.string().min(3).max(4000).parse(input.question);
    const { jobLabel, prepSummary } = await loadOwnedContext(
      user.id,
      input.jobId,
      input.stageId,
    );

    const hits = await searchKnowledgeForUser(user.id, question, 6);
    const { system, prompt } = buildSuggestionPrompt({
      question,
      jobLabel,
      prepSummary,
      retrieved: hits.map((hit) => ({ title: hit.title, snippet: hit.snippet })),
    });

    const { text, generatedBy } = await runModel(user.id, system, prompt);
    const parsed = CopilotSuggestionSchema.parse(extractJsonObject(text));
    return { success: true, data: { ...parsed, generatedBy } };
  } catch (error) {
    return handleError(error, "Failed to suggest an answer.");
  }
};

// Mock mode: one exchange at a time. Empty history asks the first question.
export const mockInterviewTurn = async (input: {
  jobId: string;
  stageId?: string;
  history: { role: "interviewer" | "candidate"; text: string }[];
}): Promise<ActionResult<MockTurn>> => {
  try {
    const user = await requireUser();
    const history = z.array(MockHistoryItemSchema).max(40).parse(input.history);
    const { jobLabel, prepSummary } = await loadOwnedContext(
      user.id,
      input.jobId,
      input.stageId,
    );

    const { system, prompt } = buildMockPrompt({
      history,
      jobLabel,
      prepSummary,
    });
    const { text, generatedBy } = await runModel(user.id, system, prompt);
    const parsed = MockTurnSchema.parse(extractJsonObject(text));
    return { success: true, data: { ...parsed, generatedBy } };
  } catch (error) {
    return handleError(error, "Failed to run the mock interview.");
  }
};

// Debrief mode: transcript -> summary + questions banked (and linked, marked
// asked, when a stage is given).
export const debriefInterview = async (input: {
  jobId: string;
  stageId?: string;
  transcript: string;
}): Promise<
  ActionResult<Debrief & { createdQuestions: number; linked: boolean }>
> => {
  try {
    const user = await requireUser();
    const transcript = z.string().min(30).max(100_000).parse(input.transcript);
    const { jobLabel } = await loadOwnedContext(
      user.id,
      input.jobId,
      input.stageId,
    );

    const { system, prompt } = buildDebriefPrompt({ transcript, jobLabel });
    const { text, generatedBy } = await runModel(user.id, system, prompt);
    const debrief = {
      ...DebriefSchema.parse(extractJsonObject(text)),
      generatedBy,
    };

    const questions = [...new Set(debrief.questionsAsked.map((q) => q.trim()).filter(Boolean))];
    let created = 0;
    const ids: string[] = [];

    if (questions.length > 0) {
      const existing = await prisma.question.findMany({
        where: { createdBy: user.id, question: { in: questions } },
        select: { id: true, question: true },
      });
      const idByText = new Map(existing.map((row) => [row.question, row.id]));

      for (const question of questions) {
        if (idByText.has(question)) {
          ids.push(idByText.get(question)!);
          continue;
        }
        const row = await prisma.question.create({
          data: { question, answer: "TBD", createdBy: user.id },
        });
        ids.push(row.id);
        created++;
      }
    }

    let linked = false;
    if (input.stageId && ids.length > 0) {
      const result = await addStagePrepQuestions(input.stageId, ids);
      if (result?.success) {
        linked = true;
        await prisma.jobStagePrepQuestion.updateMany({
          where: { stageId: input.stageId, questionId: { in: ids } },
          data: { asked: true, askedAt: new Date() },
        });
      }
    }

    return {
      success: true,
      data: { ...debrief, createdQuestions: created, linked },
    };
  } catch (error) {
    return handleError(error, "Failed to debrief the interview.");
  }
};
