import {
  analyzeEmailSignal,
  applyEmailSignal,
} from "@/actions/signal.actions";
import { addJobStage } from "@/actions/jobStage.actions";
import {
  getAgentRuntime,
  getAgentRuntimeSettings,
} from "@/lib/agent/runtime";
import { getCurrentUser } from "@/utils/user.utils";
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

vi.mock("@prisma/client", () => {
  const mPrismaClient = {
    job: { findFirst: vi.fn() },
    jobStageType: { findMany: vi.fn() },
  };
  return { PrismaClient: vi.fn(function () { return mPrismaClient; }) };
});

vi.mock("@/utils/user.utils", () => ({ getCurrentUser: vi.fn() }));
vi.mock("@/lib/agent/runtime", () => ({
  getAgentRuntime: vi.fn(),
  getAgentRuntimeSettings: vi.fn(),
}));
vi.mock("@/actions/jobStage.actions", () => ({ addJobStage: vi.fn() }));

const emailText =
  "Hi Alex, we would like to invite you to a technical interview on Monday. Please confirm.";

describe("signal.actions", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    (getCurrentUser as any).mockResolvedValue({ id: "user-id" });
  });

  describe("analyzeEmailSignal", () => {
    it("returns a parsed proposal without writing anything", async () => {
      (prisma.job.findFirst as any).mockResolvedValue({
        id: "job-1",
        JobTitle: { label: "Backend Engineer" },
        Company: { label: "Acme" },
      });
      (prisma.jobStageType.findMany as any).mockResolvedValue([
        { id: "st-1", label: "Technical interview", value: "technical" },
      ]);
      (getAgentRuntime as any).mockResolvedValue({
        id: "builtin",
        run: vi.fn().mockResolvedValue({
          text: '```json\n{"signal":"interview","stageTypeId":"st-1","summary":"Technical interview invite","confidence":0.9}\n```',
        }),
      });
      (getAgentRuntimeSettings as any).mockResolvedValue({
        runtime: "builtin",
        opencodeBaseUrl: "",
        opencodeModel: "",
        hasOpencodeToken: false,
      });

      const result = await analyzeEmailSignal({ jobId: "job-1", emailText });

      expect(result.success).toBe(true);
      if (result.success && result.data) {
        expect(result.data.signal).toBe("interview");
        expect(result.data.stageTypeId).toBe("st-1");
      }
      expect(addJobStage).not.toHaveBeenCalled();
    });

    it("refuses a job that is not the user's", async () => {
      (prisma.job.findFirst as any).mockResolvedValue(null);
      const result = await analyzeEmailSignal({ jobId: "job-1", emailText });
      expect(result.success).toBe(false);
      expect(prisma.job.findFirst).toHaveBeenCalledWith(
        expect.objectContaining({ where: { id: "job-1", userId: "user-id" } }),
      );
    });
  });

  describe("applyEmailSignal", () => {
    it("adds the stage as current through the normal stage path", async () => {
      (addJobStage as any).mockResolvedValue({
        success: true,
        data: { id: "stage-1" },
      });

      const result = await applyEmailSignal({
        jobId: "job-1",
        stageTypeId: "st-1",
        notes: "Technical interview invite",
        outcome: "scheduled",
      });

      expect(result).toEqual({ success: true, data: { stageId: "stage-1" } });
      expect(addJobStage).toHaveBeenCalledWith(
        expect.objectContaining({
          jobId: "job-1",
          stageTypeId: "st-1",
          outcome: "scheduled",
          setAsCurrent: true,
        }),
      );
    });

    it("passes a stage failure through", async () => {
      (addJobStage as any).mockResolvedValue({
        success: false,
        message: "Job not found",
      });
      const result = await applyEmailSignal({
        jobId: "job-1",
        stageTypeId: "st-1",
      });
      expect(result.success).toBe(false);
    });
  });
});
