import { z } from "zod";

export const CandidateLanguageSchema = z.object({
  language: z.string().min(1).max(80),
  level: z.string().max(40),
});

export const CandidatePreferencesSchema = z.object({
  salaryBaseline: z.string().max(200).default(""),
  targetRoles: z.array(z.string().min(1).max(200)).max(50).default([]),
  targetSectors: z.array(z.string().min(1).max(200)).max(50).default([]),
  dealBreakers: z.array(z.string().min(1).max(500)).max(50).default([]),
  languages: z.array(CandidateLanguageSchema).max(20).default([]),
});

export const CandidateProfileFormSchema = z.object({
  fullName: z.string().max(200).default(""),
  headline: z.string().max(300).default(""),
  email: z.union([z.string().email(), z.literal("")]).default(""),
  phone: z.string().max(50).default(""),
  location: z.string().max(200).default(""),
  profileMarkdown: z.string().max(200_000).default(""),
  behavioralMarkdown: z.string().max(200_000).default(""),
  writingStyleMarkdown: z.string().max(200_000).default(""),
  preferences: CandidatePreferencesSchema.optional(),
});

export const ImportCandidateProfileSchema = z.object({
  profileMarkdown: z.string().min(1).max(200_000),
  behavioralMarkdown: z.string().max(200_000).default(""),
  writingStyleMarkdown: z.string().max(200_000).default(""),
});
