"use server";
import MarkdownIt from "markdown-it";
import prisma from "@/lib/db";
import { handleError } from "@/lib/utils";
import { requireUser } from "./shared";
import { APP_CONSTANTS } from "@/lib/constants";
import {
  buildCoverLetterTitle,
  buildCoverLetterVariantTitle,
} from "@/lib/coverLetterTitle";

// html:false escapes raw HTML in the model output before it is ever stored,
// so the saved document is the same shape a hand-written letter produces.
const md = new MarkdownIt({ html: false, linkify: false, breaks: true });

export const getCoverLetterList = async (
  page: number = 1,
  limit: number = APP_CONSTANTS.RECORDS_PER_PAGE
): Promise<any | undefined> => {
  try {
    const user = await requireUser();
    const skip = (page - 1) * limit;

    const [data, total] = await Promise.all([
      prisma.coverLetter.findMany({
        where: {
          profile: {
            userId: user.id,
          },
        },
        skip,
        take: limit,
        select: {
          id: true,
          profileId: true,
          title: true,
          content: true,
          language: true,
          createdAt: true,
          updatedAt: true,
          _count: {
            select: {
              Job: true,
              jobLinks: true,
            },
          },
        },
        orderBy: {
          createdAt: "desc",
        },
      }),
      prisma.coverLetter.count({
        where: {
          profile: {
            userId: user.id,
          },
        },
      }),
    ]);
    return { data, total, success: true };
  } catch (error) {
    const msg = "Failed to get cover letter list.";
    return handleError(error, msg);
  }
};

export const createCoverLetter = async (
  title: string,
  content: string
): Promise<any | undefined> => {
  try {
    const user = await requireUser();

    const value = title.trim().toLowerCase();
    const titleExists = await prisma.coverLetter.findFirst({
      where: {
        title: value,
        profile: {
          userId: user.id,
        },
      },
    });

    if (titleExists) {
      throw new Error("Cover letter title already exists!");
    }

    const profile = await prisma.profile.findFirst({
      where: {
        userId: user.id,
      },
    });

    const res = profile?.id
      ? await prisma.coverLetter.create({
          data: {
            profileId: profile.id,
            title,
            content,
          },
        })
      : await prisma.profile.create({
          data: {
            userId: user.id,
            coverLetters: {
              create: [{ title, content }],
            },
          },
        });

    return { success: true, data: res };
  } catch (error) {
    const msg = "Failed to create cover letter.";
    return handleError(error, msg);
  }
};

export const updateCoverLetter = async (
  id: string,
  title: string,
  content: string
): Promise<any | undefined> => {
  try {
    const user = await requireUser();

    const res = await prisma.coverLetter.update({
      where: { id, profile: { userId: user.id } },
      data: { title, content },
    });

    return { success: true, data: res };
  } catch (error) {
    const msg = "Failed to update cover letter.";
    return handleError(error, msg);
  }
};

export const deleteCoverLetterById = async (
  coverLetterId: string
): Promise<any | undefined> => {
  try {
    const user = await requireUser();

    await prisma.coverLetter.delete({
      where: { id: coverLetterId, profile: { userId: user.id } },
    });

    return { success: true };
  } catch (error) {
    const msg = "Failed to delete cover letter.";
    return handleError(error, msg);
  }
};

export const generateCoverLetterForJob = async (
  jobId: string,
  markdown: string
): Promise<any | undefined> => {
  try {
    const user = await requireUser();

    if (
      !markdown ||
      markdown.trim().length < APP_CONSTANTS.MIN_COVER_LETTER_CHARS
    ) {
      throw new Error("Generated cover letter was too short to save.");
    }

    const job = await prisma.job.findUnique({
      where: { id: jobId, userId: user.id },
      include: { JobTitle: true, Company: true },
    });

    if (!job) {
      throw new Error("Job not found");
    }

    const profile = await prisma.profile.findFirst({
      where: { userId: user.id },
    });

    if (!profile) {
      throw new Error("No profile found for this user.");
    }

    const existing = await prisma.coverLetter.findMany({
      where: { profile: { userId: user.id } },
      select: { title: true },
    });

    const title = buildCoverLetterTitle(
      job.JobTitle?.label ?? "Cover Letter",
      job.Company?.label ?? "",
      existing.map((letter) => letter.title)
    );

    const content = md.render(markdown);

    const created = await prisma.$transaction(async (tx) => {
      const letter = await tx.coverLetter.create({
        data: { profileId: profile.id, title, content },
      });

      await tx.job.update({
        where: { id: jobId, userId: user.id },
        data: { coverLetterId: letter.id },
      });

      return letter;
    });

    return { success: true, data: { id: created.id, title: created.title } };
  } catch (error) {
    const msg = "Failed to save generated cover letter.";
    return handleError(error, msg);
  }
};

// Every generation produces a pair: the English letter and its Ukrainian
// translation. Both are saved as separate profile documents and linked to
// the job through JobCoverLetter, so repeated generations keep every variant
// instead of replacing the previous one. The legacy Job.coverLetterId pointer
// is kept on the English letter so older screens and foreign keys still work.
export const generateCoverLetterPairForJob = async (
  jobId: string,
  englishMarkdown: string,
  ukrainianMarkdown: string,
): Promise<any | undefined> => {
  try {
    const user = await requireUser();

    if (
      !englishMarkdown ||
      englishMarkdown.trim().length < APP_CONSTANTS.MIN_COVER_LETTER_CHARS ||
      !ukrainianMarkdown ||
      ukrainianMarkdown.trim().length < APP_CONSTANTS.MIN_COVER_LETTER_CHARS
    ) {
      throw new Error("Generated cover letters were too short to save.");
    }

    const job = await prisma.job.findUnique({
      where: { id: jobId, userId: user.id },
      include: { JobTitle: true, Company: true },
    });
    if (!job) {
      throw new Error("Job not found");
    }

    const profile = await prisma.profile.findFirst({
      where: { userId: user.id },
    });
    if (!profile) {
      throw new Error("No profile found for this user.");
    }

    const existing = await prisma.coverLetter.findMany({
      where: { profile: { userId: user.id } },
      select: { title: true },
    });
    const jobTitle = job.JobTitle?.label ?? "Cover Letter";
    const companyName = job.Company?.label ?? "";
    const englishTitle = buildCoverLetterVariantTitle(
      jobTitle,
      companyName,
      "English",
      existing.map((letter) => letter.title),
    );
    const ukrainianTitle = buildCoverLetterVariantTitle(
      jobTitle,
      companyName,
      "Українська",
      [...existing.map((letter) => letter.title), englishTitle],
    );

    const englishContent = md.render(englishMarkdown);
    const ukrainianContent = md.render(ukrainianMarkdown);

    const created = await prisma.$transaction(async (tx: any) => {
      const english = await tx.coverLetter.create({
        data: {
          profileId: profile.id,
          title: englishTitle,
          content: englishContent,
          language: "en",
        },
      });
      const ukrainian = await tx.coverLetter.create({
        data: {
          profileId: profile.id,
          title: ukrainianTitle,
          content: ukrainianContent,
          language: "uk",
        },
      });

      await tx.jobCoverLetter.create({
        data: { jobId, coverLetterId: english.id },
      });
      await tx.jobCoverLetter.create({
        data: { jobId, coverLetterId: ukrainian.id },
      });
      await tx.job.update({
        where: { id: jobId, userId: user.id },
        data: { coverLetterId: english.id },
      });

      return {
        english: { id: english.id, title: english.title },
        ukrainian: { id: ukrainian.id, title: ukrainian.title },
      };
    });

    return { success: true, data: created };
  } catch (error) {
    const msg = "Failed to save generated cover letters.";
    return handleError(error, msg);
  }
};
