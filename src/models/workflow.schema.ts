import { z } from "zod";
import { GenerateDocumentInputSchema } from "@/models/document.schema";

export const FitEvaluationInputSchema = z.object({
  jobTitle: z.string().max(200).default(""),
  company: z.string().max(200).default(""),
  jobDescription: z
    .string()
    .min(50, "Paste at least a few lines of the job posting.")
    .max(50_000),
});

export const FitEvaluationResultSchema = z.object({
  score: z.number().min(0).max(100),
  recommendation: z.enum(["strong", "good", "partial", "weak"]),
  summary: z.string(),
  strengths: z.array(z.string()).default([]),
  gaps: z.array(z.string()).default([]),
});

export const WorkflowRunInputSchema = z.discriminatedUnion("workflow", [
  z.object({
    workflow: z.literal("fit-evaluation"),
    input: FitEvaluationInputSchema,
  }),
  z.object({
    workflow: z.literal("document"),
    input: GenerateDocumentInputSchema,
  }),
]);

export const AgentRuntimeSettingsSchema = z.object({
  runtime: z.enum(["builtin", "opencode"]),
  opencodeBaseUrl: z.union([z.string().url(), z.literal("")]),
  opencodeModel: z.string().max(200),
  // Interview-only override; empty runtime = follow the global settings.
  copilotRuntime: z.enum(["", "builtin", "opencode"]).default(""),
  copilotModel: z.string().max(200).default(""),
  // Write-only: omitted or empty keeps the stored token.
  opencodeToken: z.string().max(500).optional(),
});
