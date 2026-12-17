import { z } from "zod";
import { STAGE_OUTCOMES } from "@/lib/constants";

const outcomeValues = STAGE_OUTCOMES.map((outcome) => outcome.value) as [
  string,
  ...string[],
];

// What an incoming email implies for one application, before the user approves
// anything. The model proposes; nothing is written until they confirm.
export const EmailSignalSchema = z.object({
  signal: z.enum([
    "interview",
    "assessment",
    "offer",
    "rejection",
    "follow-up",
    "unknown",
  ]),
  stageTypeId: z.string().optional(),
  outcome: z.enum(outcomeValues).optional(),
  summary: z.string().max(1000),
  confidence: z.number().min(0).max(1),
});

export type EmailSignal = z.infer<typeof EmailSignalSchema>;

export const AnalyzeEmailSignalSchema = z.object({
  jobId: z.string().min(1),
  emailText: z.string().min(20).max(50_000),
});

export const ApplyEmailSignalSchema = z.object({
  jobId: z.string().min(1),
  stageTypeId: z.string().min(1),
  notes: z.string().max(2000).optional(),
  outcome: z.enum(outcomeValues).optional(),
});
