import { z } from "zod";

// Structured output of the tailored-CV generation: every field maps onto the
// sections of a Resume record, not a rendered document. Experience entries
// carry no employer/date of their own — the save action pairs index i with
// the master resume's i-th role, so the model can rewrite descriptions and
// reorder bullets but can never invent or drop a role.
export const TailoredCvDraftSchema = z.object({
  headline: z.string().trim().min(1).max(200),
  summary: z.string().trim().min(20).max(3000),
  skills: z.array(z.string().trim().min(1).max(120)).max(100).default([]),
  experience: z
    .array(
      z.object({
        intro: z.string().trim().max(2000).default(""),
        bullets: z.array(z.string().trim().min(1).max(1000)).max(12).default([]),
      }),
    )
    .max(20)
    .default([]),
});

export type TailoredCvDraft = z.infer<typeof TailoredCvDraftSchema>;
