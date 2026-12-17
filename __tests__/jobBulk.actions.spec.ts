import {
  bulkDeleteJobs,
  bulkUpdateJobStatus,
} from "@/actions/job/bulk";
import { getCurrentUser } from "@/utils/user.utils";
import { resolveStageTypeForStatusId } from "@/lib/jobs/resolve";
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

vi.mock("@prisma/client", () => {
  const m: any = {
    job: {
      deleteMany: vi.fn(),
      findMany: vi.fn(),
      findFirst: vi.fn(),
      update: vi.fn(),
    },
    jobStage: { findFirst: vi.fn(), create: vi.fn() },
  };
  m.$transaction = vi.fn((fn: any) => fn(m));
  return { PrismaClient: vi.fn(function () { return m; }) };
});

vi.mock("@/utils/user.utils", () => ({ getCurrentUser: vi.fn() }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/jobs/resolve", () => ({
  resolveStageTypeForStatusId: vi.fn(),
}));
vi.mock("@/actions/jobStage/shared", async (importOriginal) => {
  const actual = await importOriginal<Record<string, unknown>>();
  return { ...actual, promoteStage: vi.fn().mockResolvedValue(undefined) };
});

const status = { id: "st-interview", label: "Interview", value: "interview" };

describe("bulk job actions", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    (getCurrentUser as any).mockResolvedValue({ id: "user-1" });
  });

  describe("bulkDeleteJobs", () => {
    it("deletes only the caller's deduped jobs", async () => {
      (prisma.job.deleteMany as any).mockResolvedValue({ count: 2 });

      const result = await bulkDeleteJobs(["job-1", "job-2", "job-1"]);

      expect(result).toEqual({ success: true, deleted: 2 });
      expect(prisma.job.deleteMany).toHaveBeenCalledWith({
        where: { id: { in: ["job-1", "job-2"] }, userId: "user-1" },
      });
    });

    it("rejects an empty selection before touching the database", async () => {
      const result = await bulkDeleteJobs([]);
      expect(result.success).toBe(false);
      expect(prisma.job.deleteMany).not.toHaveBeenCalled();
    });
  });

  describe("bulkUpdateJobStatus", () => {
    it("updates each owned job through the derived-status path", async () => {
      (prisma.job.findMany as any).mockResolvedValue([
        { id: "job-1", appliedDate: null },
        { id: "job-2", appliedDate: new Date("2026-01-01") },
      ]);
      (resolveStageTypeForStatusId as any).mockResolvedValue("stage-type-1");
      (prisma.jobStage.findFirst as any).mockResolvedValue(null);
      (prisma.job.findFirst as any).mockResolvedValue({ statusId: "old-status" });
      (prisma.jobStage.create as any).mockResolvedValue({ id: "stage-new" });
      (prisma.job.update as any).mockResolvedValue({});

      const result = await bulkUpdateJobStatus(["job-1", "job-2"], status);

      expect(result).toEqual({ success: true, updated: 2 });
      expect(resolveStageTypeForStatusId).toHaveBeenCalledTimes(1);
      expect(prisma.job.update).toHaveBeenCalledTimes(2);
      expect((prisma.job.update as any).mock.calls[0][0]).toEqual(
        expect.objectContaining({
          where: { id: "job-1", userId: "user-1" },
          data: expect.objectContaining({ statusId: "st-interview", applied: true }),
        }),
      );
    });

    it("fails cleanly when the user owns none of the ids", async () => {
      (prisma.job.findMany as any).mockResolvedValue([]);
      const result = await bulkUpdateJobStatus(["job-x"], status);
      expect(result.success).toBe(false);
      expect(resolveStageTypeForStatusId).not.toHaveBeenCalled();
    });

    it("rejects an invalid status", async () => {
      const result = await bulkUpdateJobStatus(["job-1"], {} as any);
      expect(result.success).toBe(false);
      expect(prisma.job.findMany).not.toHaveBeenCalled();
    });
  });
});
