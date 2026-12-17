import {
  listWorkflowRuns,
  runWorkflow,
} from "@/actions/workflow.actions";
import { getCurrentUser } from "@/utils/user.utils";
import { getAgentRuntime, getAgentRuntimeSettings } from "@/lib/agent/runtime";
import { getCandidateProfile } from "@/actions/candidateProfile.actions";
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

vi.mock("@prisma/client", () => {
  const mPrismaClient = {
    workflowRun: {
      create: vi.fn(),
      update: vi.fn(),
      findMany: vi.fn(),
      findFirst: vi.fn(),
    },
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
  saveAgentRuntimeSettings: vi.fn(),
}));

const input = {
  jobTitle: "Backend Engineer",
  company: "Acme",
  jobDescription: "Laravel, PHP, MySQL and Redis. ".repeat(3),
};

const runningRow = {
  id: "run-1",
  workflow: "fit-evaluation",
  runtime: "builtin",
  model: null,
  status: "running",
  input: JSON.stringify(input),
  output: null,
  log: "",
  error: null,
  startedAt: new Date("2026-12-08T10:00:00Z"),
  completedAt: null,
};

const completedRow = {
  ...runningRow,
  status: "completed",
  model: "ollama/qwen",
  output: JSON.stringify({
    score: 80,
    recommendation: "strong",
    summary: "Great fit",
    strengths: ["PHP"],
    gaps: [],
  }),
  log: '```json\n{"score": 80}\n```',
  completedAt: new Date("2026-12-08T10:01:00Z"),
};

describe("workflow.actions", () => {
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

  it("runs the pilot workflow and stores the parsed result", async () => {
    const run = vi.fn().mockResolvedValue({
      text: '```json\n{"score": 80, "recommendation": "strong", "summary": "Great fit", "strengths": ["PHP"], "gaps": []}\n```',
      model: "ollama/qwen",
    });
    (getAgentRuntime as any).mockResolvedValue({ id: "builtin", run });
    (prisma.workflowRun.create as any).mockResolvedValue(runningRow);
    (prisma.workflowRun.update as any).mockResolvedValue(completedRow);

    const result = await runWorkflow({ workflow: "fit-evaluation", input });

    expect(result.success).toBe(true);
    if (result.success && result.data) {
      expect(result.data.status).toBe("completed");
      expect((result.data.output as any).score).toBe(80);
    }
    expect(run).toHaveBeenCalledTimes(1);
    const update = (prisma.workflowRun.update as any).mock.calls[0][0];
    expect(update.data.status).toBe("completed");
  });

  it("marks the run failed when the runtime throws", async () => {
    (getAgentRuntime as any).mockResolvedValue({
      id: "builtin",
      run: vi.fn().mockRejectedValue(new Error("model exploded")),
    });
    (prisma.workflowRun.create as any).mockResolvedValue(runningRow);
    (prisma.workflowRun.update as any).mockResolvedValue({
      ...runningRow,
      status: "failed",
      error: "model exploded",
    });

    const result = await runWorkflow({ workflow: "fit-evaluation", input });

    expect(result.success).toBe(false);
    const update = (prisma.workflowRun.update as any).mock.calls[0][0];
    expect(update.data.status).toBe("failed");
    expect(update.data.error).toBe("model exploded");
  });

  it("rejects an invalid input before creating a run", async () => {
    const result = await runWorkflow({
      workflow: "fit-evaluation",
      input: { ...input, jobDescription: "too short" },
    });
    expect(result.success).toBe(false);
    expect(prisma.workflowRun.create).not.toHaveBeenCalled();
  });

  it("runs a multi-call workflow through its execute hook", async () => {
    const run = vi
      .fn()
      .mockResolvedValueOnce({
        text: '{"kind":"cv","headline":"h","summary":"s","experience":[],"skills":["PHP"]}',
      })
      .mockResolvedValueOnce({ text: "Add measurable outcomes." })
      .mockResolvedValueOnce({
        text: '```json\n{"kind":"cv","headline":"h2","summary":"s","experience":[],"skills":["PHP","MySQL"]}\n```',
      });
    (getAgentRuntime as any).mockResolvedValue({ id: "builtin", run });
    (prisma.workflowRun.create as any).mockResolvedValue({
      ...runningRow,
      workflow: "document",
    });
    (prisma.workflowRun.update as any).mockImplementation(
      async ({ data }: any) => ({ ...runningRow, workflow: "document", ...data }),
    );

    const result = await runWorkflow({
      workflow: "document",
      input: {
        kind: "cv",
        jobTitle: "Backend",
        company: "Acme",
        jobDescription: "Laravel PHP MySQL Redis Docker Kubernetes. ".repeat(3),
      },
    });

    // draft -> review -> revise
    expect(run).toHaveBeenCalledTimes(3);
    expect(result.success).toBe(true);
    if (result.success && result.data) {
      expect(result.data.status).toBe("completed");
      expect((result.data.output as any).skills).toEqual(["PHP", "MySQL"]);
    }
  });

  it("lists runs newest first as workflow data", async () => {    (prisma.workflowRun.findMany as any).mockResolvedValue([completedRow]);

    const result = await listWorkflowRuns();

    expect(result.success).toBe(true);
    if (result.success && result.data) {
      expect(result.data).toHaveLength(1);
      expect(result.data[0].workflow).toBe("fit-evaluation");
      expect(result.data[0].status).toBe("completed");
      expect((result.data[0].output as any).score).toBe(80);
    }
    expect(prisma.workflowRun.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { userId: "user-id" } }),
    );
  });
});
