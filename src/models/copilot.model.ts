import { z } from "zod";

export const CopilotSuggestionSchema = z.object({
  outline: z.array(z.string().max(400)).max(8).default([]),
  keyPoints: z.array(z.string().max(400)).max(10).default([]),
  starHint: z.string().max(1200).optional(),
  followUpQuestions: z.array(z.string().max(300)).max(6).default([]),
  caution: z.string().max(500).optional(),
  // Added by the server after parsing: which model actually answered.
  generatedBy: z.string().max(200).optional(),
});

export type CopilotSuggestion = z.infer<typeof CopilotSuggestionSchema>;

export const DebriefSchema = z.object({
  summary: z.string().max(3000),
  questionsAsked: z.array(z.string().max(500)).max(30).default([]),
  nextSteps: z.array(z.string().max(300)).max(10).default([]),
  generatedBy: z.string().max(200).optional(),
});

export type Debrief = z.infer<typeof DebriefSchema>;

export const MockTurnSchema = z.object({
  feedback: z.string().max(1500).optional(),
  nextQuestion: z.string().max(800),
  isFinal: z.boolean().default(false),
  generatedBy: z.string().max(200).optional(),
});

export type MockTurn = z.infer<typeof MockTurnSchema>;

export const MockHistoryItemSchema = z.object({
  role: z.enum(["interviewer", "candidate"]),
  text: z.string().min(1).max(4000),
});
