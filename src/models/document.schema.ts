import { z } from "zod";

export const CvDraftSchema = z.object({
  kind: z.literal("cv"),
  headline: z.string().max(200),
  summary: z.string().max(2000),
  experience: z
    .array(
      z.object({
        title: z.string().max(200),
        company: z.string().max(200),
        period: z.string().max(100).optional(),
        bullets: z.array(z.string().max(600)).max(12),
      }),
    )
    .max(10),
  skills: z.array(z.string().max(80)).max(40),
  education: z.array(z.string().max(300)).max(10).optional(),
});

export const CoverLetterDraftSchema = z.object({
  kind: z.literal("cover-letter"),
  greeting: z.string().max(200),
  paragraphs: z.array(z.string().max(3000)).min(2).max(8),
  closing: z.string().max(300),
});

export const DocumentDraftSchema = z.discriminatedUnion("kind", [
  CvDraftSchema,
  CoverLetterDraftSchema,
]);

export const GenerateDocumentInputSchema = z.object({
  kind: z.enum(["cv", "cover-letter"]),
  jobTitle: z.string().max(200).default(""),
  company: z.string().max(200).default(""),
  jobDescription: z
    .string()
    .min(50, "Paste at least a few lines of the job posting.")
    .max(50_000),
  jobId: z.string().optional(),
});
