import {
  debriefInterview,
  mockInterviewTurn,
  suggestAnswer,
} from "@/actions/copilot.actions";
import {
  getAgentRuntime,
  getAgentRuntimeSettings,
} from "@/lib/agent/runtime";
import { searchKnowledgeForUser } from "@/lib/retrieval/search";
import { addStagePrepQuestions } from "@/actions/jobStage.actions";
import { getCurrentUser } from "@/utils/user.utils";
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

vi.mock("@prisma/client", () => {
  const mPrismaClient = {
    job: { findFirst: vi.fn() },
    jobStage: { findFirst: vi.fn() },
    question: { findMany: vi.fn(), create: vi.fn() },
    jobStagePrepQuestion: { updateMany: vi.fn() },
  };
  return { PrismaClient: vi.fn(function () { return mPrismaClient; }) };
});

vi.mock("@/utils/user.utils", () => ({ getCurrentUser: vi.fn() }));
vi.mock("@/lib/agent/runtime", () => ({
  getAgentRuntime: vi.fn(),
  getAgentRuntimeSettings: vi.fn(),
}));
vi.mock("@/lib/retrieval/search", () => ({
  searchKnowledgeForUser: vi.fn(),
}));
vi.mock("@/actions/jobStage.actions", () => ({
  addStagePrepQuestions: vi.fn(),
}));

const job = {
  id: "job-1",
  JobTitle: { label: "Backend Engineer" },
  Company: { label: "Acme" },
};

const suggestionJson = JSON.stringify({
  outline: ["Open with the monolith story", "Close with the result"],
  keyPoints: ["Cache reads"],
  starHint: "Situation: slow API",
  followUpQuestions: ["How is the team structured?"],
  caution: "Do not claim line-management experience",
});

describe("copilot.actions", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    (getCurrentUser as any).mockResolvedValue({ id: "user-id" });
    (getAgentRuntimeSettings as any).mockResolvedValue({
      runtime: "builtin",
      opencodeBaseUrl: "",
      opencodeModel: "",
      hasOpencodeToken: false,
    });
  });

  it("suggests an answer from retrieval + prep", async () => {
    (prisma.job.findFirst as any).mockResolvedValue(job);
    (prisma.jobStage.findFirst as any).mockResolvedValue({
      prepPack: JSON.stringify({
        summary: "Focus on system design",
        focusAreas: ["caching"],
        likelyQuestions: [],
      }),
    });
    (searchKnowledgeForUser as any).mockResolvedValue([
      { title: "STAR · Technical", snippet: "S: monolith" },
    ]);
    (getAgentRuntime as any).mockResolvedValue({
      id: "builtin",
      run: vi.fn().mockResolvedValue({ text: `\`\`\`json\n${suggestionJson}\n\`\`\`` }),
    });

    const result = await suggestAnswer({
      jobId: "job-1",
      stageId: "stage-1",
      question: "Tell me about a hard migration",
    });

    expect(result.success).toBe(true);
    if (result.success && result.data) {
      expect(result.data.outline).toHaveLength(2);
      expect(result.data.caution).toMatch(/line-management/);
    }
    expect(searchKnowledgeForUser).toHaveBeenCalledWith(
      "user-id",
      "Tell me about a hard migration",
      6,
    );
  });

  it("refuses a job that is not the user's", async () => {
    (prisma.job.findFirst as any).mockResolvedValue(null);
    const result = await suggestAnswer({
      jobId: "job-1",
      question: "Why us?",
    });
    expect(result.success).toBe(false);
  });

  it("runs a mock turn with history", async () => {
    (prisma.job.findFirst as any).mockResolvedValue(job);
    (getAgentRuntime as any).mockResolvedValue({
      id: "builtin",
      run: vi.fn().mockResolvedValue({
        text: JSON.stringify({
          feedback: "Good structure, add numbers.",
          nextQuestion: "How would you cache that?",
          isFinal: false,
        }),
      }),
    });

    const result = await mockInterviewTurn({
      jobId: "job-1",
      history: [
        { role: "interviewer", text: "Design X" },
        { role: "candidate", text: "I would shard it" },
      ],
    });

    expect(result.success).toBe(true);
    if (result.success && result.data) {
      expect(result.data.nextQuestion).toContain("cache");
      expect(result.data.feedback).toMatch(/numbers/);
    }
  });

  it("debrief banks questions and marks them asked on the stage", async () => {
    (prisma.job.findFirst as any).mockResolvedValue(job);
    (getAgentRuntime as any).mockResolvedValue({
      id: "builtin",
      run: vi.fn().mockResolvedValue({
        text: JSON.stringify({
          summary: "Technical deep-dive went well.",
          questionsAsked: ["What is Redis?", "Design a rate limiter"],
          nextSteps: ["Send follow-up notes"],
        }),
      }),
    });
    (prisma.question.findMany as any).mockResolvedValue([
      { id: "q-1", question: "What is Redis?" },
    ]);
    (prisma.question.create as any).mockResolvedValue({ id: "q-2" });
    (addStagePrepQuestions as any).mockResolvedValue({ success: true, data: [] });
    (prisma.jobStagePrepQuestion.updateMany as any).mockResolvedValue({ count: 2 });

    const result = await debriefInterview({
      jobId: "job-1",
      stageId: "stage-1",
      transcript: "Interviewer asked about Redis and rate limiters.",
    });

    expect(result.success).toBe(true);
    if (result.success && result.data) {
      expect(result.data.createdQuestions).toBe(1);
      expect(result.data.linked).toBe(true);
    }
    expect(prisma.jobStagePrepQuestion.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { stageId: "stage-1", questionId: { in: ["q-1", "q-2"] } },
      }),
    );
  });
});
