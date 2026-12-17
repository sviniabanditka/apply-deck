import {
  addPrepPackQuestionsToBank,
  generateStagePrepPack,
} from "@/actions/prep.actions";
import { getCandidateProfile } from "@/actions/candidateProfile.actions";
import {
  getAgentRuntime,
  getAgentRuntimeSettings,
} from "@/lib/agent/runtime";
import { addStagePrepQuestions } from "@/actions/jobStage.actions";
import { getCurrentUser } from "@/utils/user.utils";
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

vi.mock("@prisma/client", () => {
  const mPrismaClient = {
    jobStage: { findFirst: vi.fn(), findMany: vi.fn(), update: vi.fn() },
    question: { findMany: vi.fn(), create: vi.fn() },
  };
  return { PrismaClient: vi.fn(function () { return mPrismaClient; }) };
});

vi.mock("@/utils/user.utils", () => ({ getCurrentUser: vi.fn() }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/actions/candidateProfile.actions", () => ({
  getCandidateProfile: vi.fn(),
}));
vi.mock("@/lib/agent/runtime", () => ({
  getAgentRuntime: vi.fn(),
  getAgentRuntimeSettings: vi.fn(),
}));
vi.mock("@/actions/jobStage.actions", () => ({
  addStagePrepQuestions: vi.fn(),
}));

const pack = {
  summary: "Focus on system design.",
  focusAreas: ["system design"],
  likelyQuestions: [
    {
      question: "Design a rate limiter",
      category: "system-design",
      keyPoints: ["token bucket"],
    },
    {
      question: "Tell me about a migration",
      category: "behavioral",
      keyPoints: [],
    },
  ],
  starStories: [],
  questionsToAsk: ["How is the team structured?"],
  researchChecklist: ["Product"],
  gapsToAddress: [],
};

describe("prep.actions", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    (getCurrentUser as any).mockResolvedValue({ id: "user-id" });
    (getCandidateProfile as any).mockResolvedValue({
      success: true,
      data: { profileMarkdown: "# Profile" },
    });
    (getAgentRuntimeSettings as any).mockResolvedValue({
      runtime: "builtin",
      opencodeBaseUrl: "",
      opencodeModel: "",
      hasOpencodeToken: false,
    });
  });

  describe("generateStagePrepPack", () => {
    it("generates a pack and stores it on the stage", async () => {
      (prisma.jobStage.findFirst as any).mockResolvedValue({
        id: "stage-1",
        jobId: "job-1",
        createdAt: new Date("2026-12-01"),
        occurredAt: new Date("2026-12-10"),
        format: null,
        location: null,
        notes: null,
        StageType: { label: "Technical", value: "technical" },
        Job: {
          description: "<p>Build systems</p>",
          JobTitle: { label: "Backend" },
          Company: { label: "Acme" },
          documents: [
            {
              kind: "cv",
              title: "CV · Acme",
              source: JSON.stringify({
                kind: "cv",
                headline: "h",
                summary: "s",
                experience: [],
                skills: ["PHP"],
              }),
            },
          ],
        },
      });
      (prisma.jobStage.findMany as any).mockResolvedValue([]);
      (getAgentRuntime as any).mockResolvedValue({
        id: "builtin",
        run: vi.fn().mockResolvedValue({
          text: `\`\`\`json\n${JSON.stringify(pack)}\n\`\`\``,
        }),
      });
      (prisma.jobStage.update as any).mockResolvedValue({});

      const result = await generateStagePrepPack("stage-1");

      expect(result.success).toBe(true);
      if (result.success && result.data) {
        expect(result.data.likelyQuestions).toHaveLength(2);
      }
      expect(prisma.jobStage.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: "stage-1" },
          data: expect.objectContaining({
            prepPack: expect.any(String),
            prepGeneratedAt: expect.any(Date),
          }),
        }),
      );
    });

    it("refuses a stage that is not the user's", async () => {
      (prisma.jobStage.findFirst as any).mockResolvedValue(null);
      const result = await generateStagePrepPack("stage-1");
      expect(result.success).toBe(false);
      expect(prisma.jobStage.update).not.toHaveBeenCalled();
    });
  });

  describe("addPrepPackQuestionsToBank", () => {
    it("reuses existing bank questions and links them", async () => {
      (prisma.jobStage.findFirst as any).mockResolvedValue({
        id: "stage-1",
        prepPack: JSON.stringify(pack),
      });
      (prisma.question.findMany as any).mockResolvedValue([
        { id: "q-1", question: "Design a rate limiter" },
        { id: "q-2", question: "Tell me about a migration" },
      ]);
      (addStagePrepQuestions as any).mockResolvedValue({ success: true, data: [] });

      const result = await addPrepPackQuestionsToBank("stage-1");

      expect(result).toEqual({
        success: true,
        data: { created: 0, linked: 2 },
      });
      expect(prisma.question.create).not.toHaveBeenCalled();
      expect(addStagePrepQuestions).toHaveBeenCalledWith("stage-1", [
        "q-1",
        "q-2",
      ]);
    });

    it("creates the missing questions first", async () => {
      (prisma.jobStage.findFirst as any).mockResolvedValue({
        id: "stage-1",
        prepPack: JSON.stringify(pack),
      });
      (prisma.question.findMany as any).mockResolvedValue([]);
      (prisma.question.create as any)
        .mockResolvedValueOnce({ id: "q-1" })
        .mockResolvedValueOnce({ id: "q-2" });
      (addStagePrepQuestions as any).mockResolvedValue({ success: true, data: [] });

      const result = await addPrepPackQuestionsToBank("stage-1");

      expect(result).toEqual({
        success: true,
        data: { created: 2, linked: 2 },
      });
      expect(prisma.question.create).toHaveBeenCalledWith({
        data: {
          question: "Design a rate limiter",
          answer: "TBD",
          createdBy: "user-id",
        },
      });
    });

    it("refuses when no pack was generated", async () => {
      (prisma.jobStage.findFirst as any).mockResolvedValue({
        id: "stage-1",
        prepPack: null,
      });
      const result = await addPrepPackQuestionsToBank("stage-1");
      expect(result.success).toBe(false);
    });
  });
});
