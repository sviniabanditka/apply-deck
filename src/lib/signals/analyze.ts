import prisma from "@/lib/db";
import { EmailSignal, EmailSignalSchema } from "@/models/signal.model";
import {
  getAgentRuntime,
  getAgentRuntimeSettings,
} from "@/lib/agent/runtime";
import { buildSignalPrompt } from "./index";
import { extractJsonObject } from "@/lib/workflows/parse";

// The one analyze implementation, shared by the manual paste flow and the
// IMAP scan. Ownership of the job is enforced here, not by callers.
export async function analyzeSignalForUser(
  userId: string,
  jobId: string,
  emailText: string,
): Promise<EmailSignal> {
  const job = await prisma.job.findFirst({
    where: { id: jobId, userId },
    include: { JobTitle: true, Company: true },
  });
  if (!job) throw new Error("Job not found.");

  const stageTypes = await prisma.jobStageType.findMany({
    where: { createdBy: userId },
    orderBy: { sortOrder: "asc" },
    select: { id: true, label: true, value: true },
  });

  const runtime = await getAgentRuntime(userId);
  const settings = await getAgentRuntimeSettings(userId);
  const model =
    settings.runtime === "opencode"
      ? settings.opencodeModel || undefined
      : undefined;

  const { system, prompt } = buildSignalPrompt({
    emailText,
    jobLabel: `${job.JobTitle?.label ?? "Job"}${
      job.Company?.label ? ` at ${job.Company.label}` : ""
    }`,
    stageTypes,
  });

  const result = await runtime.run({ system, prompt, model });
  return EmailSignalSchema.parse(extractJsonObject(result.text));
}
