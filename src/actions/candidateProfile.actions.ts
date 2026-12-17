"use server";
import prisma from "@/lib/db";
import { handleError } from "@/lib/utils";
import { requireUser } from "./shared";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import {
  CandidateProfileFormSchema,
  ImportCandidateProfileSchema,
} from "@/models/candidateProfile.schema";
import {
  CandidatePreferences,
  CandidateProfileData,
  defaultCandidatePreferences,
} from "@/models/candidateProfile.model";
import { parseCandidateProfileMarkdown } from "@/lib/candidateProfile/parse";
import { ActionResult } from "@/models/action.model";

type CandidateProfileRow = {
  id: string;
  userId: string;
  fullName: string | null;
  headline: string | null;
  email: string | null;
  phone: string | null;
  location: string | null;
  profileMarkdown: string;
  behavioralMarkdown: string;
  writingStyleMarkdown: string;
  preferences: string;
  createdAt: Date;
  updatedAt: Date;
};

const parsePreferences = (raw: string): CandidatePreferences => {
  try {
    const parsed = JSON.parse(raw || "{}");
    return {
      ...defaultCandidatePreferences,
      ...parsed,
      targetRoles: parsed.targetRoles ?? [],
      targetSectors: parsed.targetSectors ?? [],
      dealBreakers: parsed.dealBreakers ?? [],
      languages: parsed.languages ?? [],
    };
  } catch {
    return { ...defaultCandidatePreferences };
  }
};

const toProfileData = (row: CandidateProfileRow): CandidateProfileData => ({
  ...row,
  preferences: parsePreferences(row.preferences),
});

export const getCandidateProfile = async (): Promise<
  ActionResult<CandidateProfileData>
> => {
  try {
    const user = await requireUser();
    const row = await prisma.candidateProfile.findUnique({
      where: { userId: user.id },
    });

    if (!row) {
      return {
        success: true,
        data: {
          userId: user.id,
          preferences: { ...defaultCandidatePreferences },
        },
      };
    }

    return { success: true, data: toProfileData(row as CandidateProfileRow) };
  } catch (error) {
    return handleError(error, "Failed to fetch candidate profile.");
  }
};

export const saveCandidateProfile = async (
  input: z.infer<typeof CandidateProfileFormSchema>,
): Promise<ActionResult<CandidateProfileData>> => {
  try {
    const user = await requireUser();
    const parsed = CandidateProfileFormSchema.parse(input);

    const fields = {
      fullName: parsed.fullName || null,
      headline: parsed.headline || null,
      email: parsed.email || null,
      phone: parsed.phone || null,
      location: parsed.location || null,
      profileMarkdown: parsed.profileMarkdown,
      behavioralMarkdown: parsed.behavioralMarkdown,
      writingStyleMarkdown: parsed.writingStyleMarkdown,
      preferences: JSON.stringify(
        parsed.preferences ?? defaultCandidatePreferences,
      ),
    };

    const row = await prisma.candidateProfile.upsert({
      where: { userId: user.id },
      update: fields,
      create: { userId: user.id, ...fields },
    });

    revalidatePath("/dashboard/candidate");
    return { success: true, data: toProfileData(row as CandidateProfileRow) };
  } catch (error) {
    return handleError(error, "Failed to save candidate profile.");
  }
};

// One-shot import of candidate-profile markdown: keeps the raw documents,
// pulls identity fields out of them, and merges (never wipes) preferences the
// user already edited.
export const importCandidateProfileMarkdown = async (
  input: z.input<typeof ImportCandidateProfileSchema>,
): Promise<ActionResult<CandidateProfileData>> => {
  try {
    const user = await requireUser();
    const parsed = ImportCandidateProfileSchema.parse(input);
    const extracted = parseCandidateProfileMarkdown(parsed);

    const existing = await prisma.candidateProfile.findUnique({
      where: { userId: user.id },
    });
    const mergedPreferences = {
      ...(existing
        ? parsePreferences(existing.preferences)
        : defaultCandidatePreferences),
      ...extracted.preferences,
    };

    const fields = {
      fullName: extracted.fullName || null,
      email: extracted.email || null,
      phone: extracted.phone || null,
      location: extracted.location || null,
      profileMarkdown: parsed.profileMarkdown,
      behavioralMarkdown:
        parsed.behavioralMarkdown || existing?.behavioralMarkdown || "",
      writingStyleMarkdown:
        parsed.writingStyleMarkdown || existing?.writingStyleMarkdown || "",
      preferences: JSON.stringify(mergedPreferences),
    };

    const row = await prisma.candidateProfile.upsert({
      where: { userId: user.id },
      update: fields,
      create: { userId: user.id, ...fields },
    });

    revalidatePath("/dashboard/candidate");
    return { success: true, data: toProfileData(row as CandidateProfileRow) };
  } catch (error) {
    return handleError(error, "Failed to import candidate profile.");
  }
};
