import { z } from "zod";

// The interview prep pack generated for one stage. Every claim is supposed to
// come from the candidate profile; the prompt forbids invention.
export const PrepPackQuestionSchema = z.object({
  question: z.string().max(500),
  category: z.enum([
    "technical",
    "behavioral",
    "system-design",
    "culture",
    "closing",
  ]),
  whyAsked: z.string().max(500).optional(),
  keyPoints: z.array(z.string().max(500)).max(8).default([]),
  starStory: z.string().max(1000).optional(),
});

export const PrepPackStarStorySchema = z.object({
  title: z.string().max(200),
  situation: z.string().max(1000),
  task: z.string().max(1000),
  action: z.string().max(1500),
  result: z.string().max(1000),
});

export const PrepPackSchema = z.object({
  summary: z.string().max(2000),
  focusAreas: z.array(z.string().max(300)).max(10).default([]),
  likelyQuestions: z.array(PrepPackQuestionSchema).max(20).default([]),
  starStories: z.array(PrepPackStarStorySchema).max(8).default([]),
  questionsToAsk: z.array(z.string().max(300)).max(12).default([]),
  researchChecklist: z.array(z.string().max(300)).max(12).default([]),
  gapsToAddress: z
    .array(
      z.object({
        gap: z.string().max(300),
        bridge: z.string().max(600),
      }),
    )
    .max(10)
    .default([]),
});

export type PrepPack = z.infer<typeof PrepPackSchema>;
export type PrepPackQuestion = z.infer<typeof PrepPackQuestionSchema>;
