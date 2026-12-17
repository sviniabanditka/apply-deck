"use server";
import prisma from "@/lib/db";
import { handleError } from "@/lib/utils";
import { requireUser } from "./shared";
import { EmailSettingsSchema, EmailSettingsView } from "@/models/email.model";
import { EmailSignal } from "@/models/signal.model";
import type { ActionResult } from "@/models/action.model";
import {
  deleteStoredEmailSettings,
  fetchRecentEmails,
  getEmailSettingsView,
  getStoredEmailSettings,
  saveStoredEmailSettings,
} from "@/lib/email/settings";
import { scoreEmailForJob } from "@/lib/email/parse";
import { analyzeSignalForUser } from "@/lib/signals/analyze";

export interface EmailScanProposal {
  jobId: string;
  jobLabel: string;
  subject: string;
  from: string;
  signal: EmailSignal;
}

export const getEmailSettings = async (): Promise<
  ActionResult<EmailSettingsView>
> => {
  try {
    const user = await requireUser();
    return { success: true, data: await getEmailSettingsView(user.id) };
  } catch (error) {
    return handleError(error, "Failed to load email settings.");
  }
};

export const saveEmailSettings = async (input: {
  host: string;
  port: number;
  secure: boolean;
  user: string;
  password?: string;
  mailbox: string;
  daysBack: number;
  maxMessages: number;
}): Promise<ActionResult<EmailSettingsView>> => {
  try {
    const user = await requireUser();
    const parsed = EmailSettingsSchema.parse(input);
    return {
      success: true,
      data: await saveStoredEmailSettings(user.id, parsed),
    };
  } catch (error) {
    return handleError(error, "Failed to save email settings.");
  }
};

export const deleteEmailSettings = async (): Promise<
  ActionResult<{ deleted: true }>
> => {
  try {
    const user = await requireUser();
    await deleteStoredEmailSettings(user.id);
    return { success: true, data: { deleted: true } };
  } catch (error) {
    return handleError(error, "Failed to delete email settings.");
  }
};

// Fetches recent mail, matches it to open applications (company/title tokens),
// and analyzes the best matches. Proposals only — applying a stage still needs
// the user's confirmation on the job page.
export const scanEmailSignals = async (
  jobId?: string,
): Promise<ActionResult<EmailScanProposal[]>> => {
  try {
    const user = await requireUser();
    const record = await getStoredEmailSettings(user.id);
    if (!record?.password) {
      return {
        success: false,
        message:
          "No mailbox configured. Add your IMAP settings (for Gmail: imap.gmail.com, your address, and an app password) first.",
      };
    }

    const emails = await fetchRecentEmails(record);

    const jobs = await prisma.job.findMany({
      where: {
        userId: user.id,
        ...(jobId ? { id: jobId } : {}),
        Status: {
          value: {
            notIn: [
              "rejected",
              "expired",
              "archived",
              "withdrawn",
              "offer-accepted",
              "offer-declined",
            ],
          },
        },
      },
      include: { JobTitle: true, Company: true },
      take: 100,
    });

    const proposals: EmailScanProposal[] = [];
    let analyzed = 0;

    for (const email of emails) {
      if (analyzed >= 5) break;

      let bestJob: (typeof jobs)[number] | null = null;
      let bestScore = 0;
      for (const job of jobs) {
        const score = scoreEmailForJob(email, {
          company: job.Company?.label ?? "",
          title: job.JobTitle?.label ?? "",
        });
        if (score > bestScore) {
          bestScore = score;
          bestJob = job;
        }
      }
      if (!bestJob || bestScore < 2) continue;

      const signal = await analyzeSignalForUser(
        user.id,
        bestJob.id,
        email.text,
      );
      analyzed++;
      proposals.push({
        jobId: bestJob.id,
        jobLabel: `${bestJob.JobTitle?.label ?? "Job"}${
          bestJob.Company?.label ? ` · ${bestJob.Company.label}` : ""
        }`,
        subject: email.subject,
        from: email.from,
        signal,
      });
    }

    return { success: true, data: proposals };
  } catch (error) {
    return handleError(error, "Failed to scan the mailbox.");
  }
};
