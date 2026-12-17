"use server";
import { handleError } from "@/lib/utils";
import { requireUser } from "./shared";
import {
  AnalyzeEmailSignalSchema,
  ApplyEmailSignalSchema,
  EmailSignal,
} from "@/models/signal.model";
import type { ActionResult } from "@/models/action.model";
import { analyzeSignalForUser } from "@/lib/signals/analyze";
import { addJobStage } from "./jobStage.actions";

// Reads an email and proposes a stage change; writes nothing.
export const analyzeEmailSignal = async (rawInput: {
  jobId: string;
  emailText: string;
}): Promise<ActionResult<EmailSignal>> => {
  try {
    const user = await requireUser();
    const input = AnalyzeEmailSignalSchema.parse(rawInput);
    const signal = await analyzeSignalForUser(
      user.id,
      input.jobId,
      input.emailText,
    );
    return { success: true, data: signal };
  } catch (error) {
    return handleError(error, "Failed to analyze the email.");
  }
};

// Applies an approved proposal through the normal stage path, so the job's
// status stays in sync exactly as if the user had added the stage by hand.
export const applyEmailSignal = async (rawInput: {
  jobId: string;
  stageTypeId: string;
  notes?: string;
  outcome?: string;
}): Promise<ActionResult<{ stageId?: string }>> => {
  try {
    const input = ApplyEmailSignalSchema.parse(rawInput);
    const result = await addJobStage({
      jobId: input.jobId,
      stageTypeId: input.stageTypeId,
      notes: input.notes,
      outcome: input.outcome as any,
      setAsCurrent: true,
    });
    if (!result?.success) {
      return { success: false, message: result?.message ?? "Failed to add the stage." };
    }
    return { success: true, data: { stageId: result.data?.id } };
  } catch (error) {
    return handleError(error, "Failed to apply the signal.");
  }
};
