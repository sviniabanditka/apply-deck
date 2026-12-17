"use server";
import prisma from "@/lib/db";
import { handleError } from "@/lib/utils";
import { JobStatus } from "@/models/job.model";
import { revalidatePath } from "next/cache";
import { requireUser } from "../shared";
import { appendStatusStage } from "./shared";
import { jobFieldsForStage } from "../jobStage/shared";
import { resolveStageTypeForStatusId } from "@/lib/jobs/resolve";

const MAX_BULK_JOBS = 500;

const cleanIds = (jobIds: string[]): string[] =>
  [...new Set((jobIds ?? []).filter((id) => typeof id === "string" && id.length > 0))].slice(
    0,
    MAX_BULK_JOBS,
  );

export const bulkDeleteJobs = async (
  jobIds: string[],
): Promise<any | undefined> => {
  try {
    const user = await requireUser();
    const ids = cleanIds(jobIds);
    if (ids.length === 0) throw new Error("No jobs selected");

    const res = await prisma.job.deleteMany({
      where: { id: { in: ids }, userId: user.id },
    });
    revalidatePath("/dashboard");
    return { success: true, deleted: res.count };
  } catch (error) {
    return handleError(error, "Failed to delete jobs.");
  }
};

// Applies one status to many jobs through the same derived-status path as
// the single-job update: each job gets its status stage and the fields that
// follow from it (applied flag/date). Stage type resolution happens once.
export const bulkUpdateJobStatus = async (
  jobIds: string[],
  status: JobStatus,
): Promise<any | undefined> => {
  try {
    const user = await requireUser();
    const ids = cleanIds(jobIds);
    if (ids.length === 0) throw new Error("No jobs selected");
    if (!status?.id || !status?.value) throw new Error("Invalid status");

    const jobs = await prisma.job.findMany({
      where: { id: { in: ids }, userId: user.id },
      select: { id: true, appliedDate: true },
    });
    if (jobs.length === 0) throw new Error("Job not found");

    const stageTypeId = await resolveStageTypeForStatusId(status.id, user.id);
    let updated = 0;

    for (const job of jobs) {
      await prisma.$transaction(async (tx: any) => {
        await appendStatusStage(tx, job.id, status.id, stageTypeId, user.id);
        await tx.job.update({
          where: { id: job.id, userId: user.id },
          data: jobFieldsForStage(
            status.value,
            status.id,
            null,
            job.appliedDate ?? null,
          ),
        });
        updated++;
      });
    }

    revalidatePath("/dashboard");
    return { success: true, updated };
  } catch (error) {
    return handleError(error, "Failed to update job statuses.");
  }
};
