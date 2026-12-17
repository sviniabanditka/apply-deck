import { z } from "zod";
import type { CandidateProfileData } from "@/models/candidateProfile.model";
import type { WorkflowId } from "@/models/workflow.model";
import {
  FitEvaluationInputSchema,
  FitEvaluationResultSchema,
} from "@/models/workflow.schema";
import {
  DocumentDraftSchema,
  GenerateDocumentInputSchema,
} from "@/models/document.schema";
import type { AgentRuntime } from "@/lib/agent/runtime/types";
import { extractJsonObject } from "./parse";

export interface WorkflowPromptContext {
  profile: CandidateProfileData | null;
}

export interface WorkflowExecutionContext extends WorkflowPromptContext {
  runtime: AgentRuntime;
  model?: string;
  signal?: AbortSignal;
}

export interface WorkflowExecutionResult<TOutput> {
  output: TOutput;
  log: string;
}

export interface WorkflowDefinition<
  TInput extends z.ZodTypeAny = z.ZodTypeAny,
  TOutput extends z.ZodTypeAny = z.ZodTypeAny,
> {
  id: WorkflowId;
  title: string;
  description: string;
  inputSchema: TInput;
  outputSchema: TOutput;
  buildPrompt: (
    input: z.infer<TInput>,
    context: WorkflowPromptContext,
  ) => { system: string; prompt: string };
  parseOutput: (text: string) => z.infer<TOutput>;
  // Optional multi-call path. When present, the runner uses it instead of the
  // single buildPrompt -> run -> parseOutput pass.
  execute?: (
    input: z.infer<TInput>,
    context: WorkflowExecutionContext,
  ) => Promise<WorkflowExecutionResult<z.infer<TOutput>>>;
}

const profileText = (profile: CandidateProfileData | null): string => {
  if (!profile) return "No candidate profile stored yet.";
  return [
    profile.profileMarkdown,
    profile.behavioralMarkdown,
    profile.writingStyleMarkdown,
  ]
    .filter((section) => section && section.trim().length > 0)
    .join("\n\n---\n\n");
};

// ---------------------------------------------------------------- fit check

export const fitEvaluationWorkflow: WorkflowDefinition<
  typeof FitEvaluationInputSchema,
  typeof FitEvaluationResultSchema
> = {
  id: "fit-evaluation",
  title: "Job fit evaluation",
  description:
    "Score a posting against the stored candidate profile and say what fits and what does not.",
  inputSchema: FitEvaluationInputSchema,
  outputSchema: FitEvaluationResultSchema,

  buildPrompt(input, context) {
    const system = [
      "You are an expert technical recruiter evaluating candidate-job fit.",
      "Weigh must-have requirements above nice-to-haves; credit transferable skills.",
      "Return ONLY a JSON object, no prose around it, with this exact shape:",
      '{"score": <0-100 number>, "recommendation": "strong" | "good" | "partial" | "weak",',
      '"summary": "<2-3 sentences>", "strengths": ["..."], "gaps": ["..."]}',
      "Pick the recommendation consistent with the score: strong 80-100, good 65-79,",
      "partial 50-64, weak below 50.",
    ].join("\n");

    const prompt = [
      "# Candidate profile",
      profileText(context.profile),
      "",
      "# Job posting",
      input.jobTitle ? `Title: ${input.jobTitle}` : "",
      input.company ? `Company: ${input.company}` : "",
      "",
      input.jobDescription,
      "",
      "# Task",
      "Evaluate this candidate against this posting and answer with the JSON object.",
    ]
      .filter((line) => line !== "")
      .join("\n");

    return { system, prompt };
  },

  parseOutput(text) {
    return FitEvaluationResultSchema.parse(extractJsonObject(text));
  },
};

// ------------------------------------------------------------- documents

const documentShape = (kind: "cv" | "cover-letter"): string =>
  kind === "cv"
    ? '{"kind":"cv","headline":string,"summary":string,"experience":[{"title":string,"company":string,"period"?:string,"bullets":string[]}],"skills":string[],"education"?:string[]}'
    : '{"kind":"cover-letter","greeting":string,"paragraphs":string[],"closing":string}';

const buildDocumentPrompt = (
  input: z.infer<typeof GenerateDocumentInputSchema>,
  context: WorkflowPromptContext,
): { system: string; prompt: string } => {
  const what = input.kind === "cv" ? "CV" : "cover letter";
  const system = [
    `You are a senior career coach and professional ${what} writer.`,
    `Write a tailored ${what} for the candidate against the posting.`,
    "Rules:",
    "- Never invent experience, employers, dates, skills or achievements: use only facts from the candidate profile.",
    "- Follow the candidate's writing style guide when one is stored.",
    "- No cliches, no filler, no em-dashes.",
    "- Return ONLY a JSON object, no prose around it, with this exact shape:",
    documentShape(input.kind),
  ].join("\n");

  const prompt = [
    "# Candidate profile",
    profileText(context.profile),
    "",
    "# Job posting",
    input.jobTitle ? `Title: ${input.jobTitle}` : "",
    input.company ? `Company: ${input.company}` : "",
    "",
    input.jobDescription,
    "",
    "# Task",
    `Write the ${what} as the JSON object.`,
  ]
    .filter((line) => line !== "")
    .join("\n");

  return { system, prompt };
};

const parseDocumentOutput = (text: string) =>
  DocumentDraftSchema.parse(extractJsonObject(text));

const REVIEW_SYSTEM = [
  "You are a demanding hiring manager and an ATS reviewer.",
  "Critique the draft against the posting: unmet requirements, vague claims,",
  "missing ATS keywords that the profile could truthfully support, tone, length.",
  "List concrete problems only. Do not rewrite the draft.",
].join("\n");

export const documentWorkflow: WorkflowDefinition<
  typeof GenerateDocumentInputSchema,
  typeof DocumentDraftSchema
> = {
  id: "document",
  title: "Generate CV / cover letter",
  description:
    "Draft a tailored CV or cover letter, review it, and revise it before saving.",
  inputSchema: GenerateDocumentInputSchema,
  outputSchema: DocumentDraftSchema,
  buildPrompt: buildDocumentPrompt,
  parseOutput: parseDocumentOutput,

  // Drafter -> reviewer -> reviser loop used for generated documents.
  async execute(input, context) {
    const base = buildDocumentPrompt(input, context);

    const draft = await context.runtime.run({
      system: base.system,
      prompt: base.prompt,
      model: context.model,
      signal: context.signal,
    });

    const critique = await context.runtime.run({
      system: REVIEW_SYSTEM,
      prompt: [
        "# Posting",
        input.jobDescription,
        "",
        "# Draft",
        draft.text,
      ].join("\n"),
      model: context.model,
      signal: context.signal,
    });

    const final = await context.runtime.run({
      system: `${base.system}\n\nA reviewer raised these points; fix all of them without inventing facts:\n${critique.text}`,
      prompt: base.prompt,
      model: context.model,
      signal: context.signal,
    });

    return {
      output: parseDocumentOutput(final.text),
      log: [
        "--- DRAFT ---",
        draft.text,
        "--- REVIEW ---",
        critique.text,
        "--- FINAL ---",
        final.text,
      ].join("\n\n"),
    };
  },
};

export const WORKFLOWS: Record<WorkflowId, WorkflowDefinition> = {
  "fit-evaluation": fitEvaluationWorkflow as WorkflowDefinition,
  document: documentWorkflow as WorkflowDefinition,
};

export const getWorkflow = (id: WorkflowId): WorkflowDefinition =>
  WORKFLOWS[id];
