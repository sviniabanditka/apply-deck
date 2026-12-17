"use server";
import prisma from "@/lib/db";
import { handleError } from "@/lib/utils";
import { requireUser } from "./shared";
import { revalidatePath } from "next/cache";
import {
  getAgentRuntime,
  getAgentRuntimeSettings,
} from "@/lib/agent/runtime";
import { buildStagePrepPrompt, draftToText } from "@/lib/prep";
import { PrepPack, PrepPackSchema } from "@/models/prepPack.model";
import { extractJsonObject } from "@/lib/workflows/parse";
import { getCandidateProfile } from "./candidateProfile.actions";
import { addStagePrepQuestions } from "./jobStage.actions";
import type { ActionResult } from "@/models/action.model";

const parseJson = (value: string | null): unknown => {
  if (!value) return null;
  try {
    return JSON.parse(value);
  } catch {
    return null;
  }
};

// Builds a prep pack for one stage from the posting, the documents already
// submitted, earlier stages and the candidate profile, then stores it on the
// stage. Nothing is invented: the prompt only allows profile-backed claims.
export const generateStagePrepPack = async (
  stageId: string,
): Promise<ActionResult<PrepPack>> => {
  try {
    const user = await requireUser();

    const stage = await prisma.jobStage.findFirst({
      where: { id: stageId, Job: { userId: user.id } },
      include: {
        StageType: true,
        Job: {
          include: {
            JobTitle: true,
            Company: true,
            documents: { orderBy: { createdAt: "desc" }, take: 6 },
          },
        },
      },
    });
    if (!stage) return { success: false, message: "Stage not found." };

    const previousStages = await prisma.jobStage.findMany({
      where: {
        jobId: stage.jobId,
        id: { not: stage.id },
        createdAt: { lt: stage.createdAt },
      },
      include: { StageType: true },
      orderBy: { createdAt: "asc" },
    });

    const profileResult = await getCandidateProfile();
    const profile = profileResult.success ? (profileResult.data ?? null) : null;

    const runtime = await getAgentRuntime(user.id);
    const settings = await getAgentRuntimeSettings(user.id);
    const model =
      settings.runtime === "opencode"
        ? settings.opencodeModel || undefined
        : undefined;

    const { system, prompt } = buildStagePrepPrompt({
      stage: {
        typeLabel: stage.StageType.label,
        typeValue: stage.StageType.value,
        date: stage.occurredAt,
        format: stage.format,
        location: stage.location,
        notes: stage.notes,
      },
      job: {
        title: stage.Job.JobTitle?.label ?? "Job",
        company: stage.Job.Company?.label ?? "",
        description: stage.Job.description ?? "",
      },
      documents: stage.Job.documents.map((document) => ({
        kind: document.kind,
        title: document.title,
        text: draftToText(document.kind, parseJson(document.source)),
      })),
      previousStages: previousStages.map((previous) => ({
        typeLabel: previous.StageType.label,
        outcome: previous.outcome,
        notes: previous.notes,
      })),
      profile: profile
        ? {
            profileMarkdown: profile.profileMarkdown,
            behavioralMarkdown: profile.behavioralMarkdown,
            writingStyleMarkdown: profile.writingStyleMarkdown,
          }
        : null,
    });

    const result = await runtime.run({ system, prompt, model });
    const pack = PrepPackSchema.parse(extractJsonObject(result.text));

    await prisma.jobStage.update({
      where: { id: stage.id },
      data: { prepPack: JSON.stringify(pack), prepGeneratedAt: new Date() },
    });

    revalidatePath(`/dashboard/myjobs/${stage.jobId}`);
    return { success: true, data: pack };
  } catch (error) {
    return handleError(error, "Failed to generate the prep pack.");
  }
};

// Turns the generated questions into real bank entries and links them to the
// stage, so the existing prep list (asked/not asked) owns them from here.
export const addPrepPackQuestionsToBank = async (
  stageId: string,
): Promise<ActionResult<{ created: number; linked: number }>> => {
  try {
    const user = await requireUser();

    const stage = await prisma.jobStage.findFirst({
      where: { id: stageId, Job: { userId: user.id } },
      select: { id: true, prepPack: true },
    });
    if (!stage?.prepPack) {
      return { success: false, message: "Generate a prep pack first." };
    }

    const pack = PrepPackSchema.parse(JSON.parse(stage.prepPack));
    const texts = [
      ...new Set(
        pack.likelyQuestions
          .map((question) => question.question.trim())
          .filter(Boolean),
      ),
    ];
    if (texts.length === 0) {
      return { success: false, message: "The prep pack has no questions." };
    }

    const existing = await prisma.question.findMany({
      where: { createdBy: user.id, question: { in: texts } },
      select: { id: true, question: true },
    });
    const idByText = new Map(existing.map((row) => [row.question, row.id]));

    let created = 0;
    for (const text of texts) {
      if (idByText.has(text)) continue;
      const row = await prisma.question.create({
        data: { question: text, answer: "TBD", createdBy: user.id },
      });
      idByText.set(text, row.id);
      created++;
    }

    const ids = [...idByText.values()];
    const linked = await addStagePrepQuestions(stageId, ids);
    if (!linked?.success) {
      return {
        success: false,
        message: linked?.message ?? "Failed to link the questions.",
      };
    }

    return { success: true, data: { created, linked: ids.length } };
  } catch (error) {
    return handleError(error, "Failed to add the questions to the bank.");
  }
};
