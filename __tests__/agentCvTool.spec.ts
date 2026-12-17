import { buildGenerateCvTool } from "@/lib/agent/tools/generateCv";
import { resolveJobForAgent } from "@/lib/agent/jobLookup";
import { resolveMasterResumeForAgent } from "@/lib/agent/resumeLookup";
import { preprocessResume } from "@/lib/ai/tools/preprocessing";
import { preprocessJob } from "@/lib/ai/tools/preprocessing-job";
import { saveTailoredCvForJob } from "@/actions/cv.actions";
import { APP_CONSTANTS } from "@/lib/constants";
import { TEMPERATURES } from "@/lib/ai/config";
import {
  TAILORED_CV_SYSTEM_PROMPT,
  buildTailoredCvPrompt,
} from "@/lib/ai/prompts/tailored-cv";

vi.mock("@/lib/agent/jobLookup", () => ({ resolveJobForAgent: vi.fn() }));
vi.mock("@/lib/agent/resumeLookup", () => ({
  resolveMasterResumeForAgent: vi.fn(),
}));
vi.mock("@/lib/ai/tools/preprocessing", () => ({ preprocessResume: vi.fn() }));
vi.mock("@/lib/ai/tools/preprocessing-job", () => ({ preprocessJob: vi.fn() }));
vi.mock("@/actions/cv.actions", () => ({ saveTailoredCvForJob: vi.fn() }));

const streamText = vi.fn();
vi.mock("ai", async (importOriginal) => {
  const actual = await importOriginal<typeof import("ai")>();
  return { ...actual, streamText: (...args: unknown[]) => streamText(...(args as [])) };
});

const findJob = resolveJobForAgent as unknown as ReturnType<typeof vi.fn>;
const findMaster = resolveMasterResumeForAgent as unknown as ReturnType<typeof vi.fn>;
const preResume = preprocessResume as unknown as ReturnType<typeof vi.fn>;
const preJob = preprocessJob as unknown as ReturnType<typeof vi.fn>;
const save = saveTailoredCvForJob as unknown as ReturnType<typeof vi.fn>;

const RESUME_TEXT = "MASTER_CV_TEXT";
const JOB_TEXT = "JOB_DESCRIPTION_TEXT";
const MATCH_DATA = JSON.stringify({
  body: "## Keywords\n\n- Laravel\n\n## Tailoring Tips\n\n- Lead with API work.\n\n## Deal Breakers\n\n- No PHP.",
});

const MASTER = {
  id: "master-1",
  title: "Master CV (Senior Backend)",
  ResumeSections: [
    { sectionType: "summary", skills: [], workExperiences: [] },
    {
      sectionType: "skills",
      skills: [
        { tagId: "t1", category: "Programming", label: "PHP", Tag: { label: "PHP" } },
        { tagId: "t2", category: "Frameworks", label: "Laravel", Tag: { label: "Laravel" } },
      ],
      workExperiences: [],
    },
    {
      sectionType: "experience",
      skills: [],
      workExperiences: [
        {
          description:
            "<p>Health platform context.</p><ul><li><p>Old bullet</p></li></ul>",
          startDate: new Date("2025-11-01T00:00:00Z"),
          endDate: new Date("2026-10-30T00:00:00Z"),
          jobTitle: { label: "Senior Backend Engineer" },
          Company: { label: "Northwind Health" },
        },
        {
          description: "<p>Logistics context.</p>",
          startDate: new Date("2025-03-01T00:00:00Z"),
          endDate: new Date("2025-10-01T00:00:00Z"),
          jobTitle: { label: "Backend Developer" },
          Company: { label: "Acme Logistics" },
        },
      ],
    },
  ],
};

const DRAFT = {
  headline: "Senior PHP / Laravel Engineer",
  summary: "Backend engineer with 10+ years of PHP and Laravel experience.",
  skills: ["Laravel", "PHP", "Invented Skill"],
  experience: [
    { intro: "Health platform context.", bullets: ["Built the Laravel 12 API"] },
    { intro: "Logistics context.", bullets: ["Built dispatch planning"] },
  ],
};

const SAVED = {
  success: true,
  data: { id: "resume-1", title: "CV — Northwind Cloud" },
};

function textStreamOf(text: string, finishReason: unknown = "stop") {
  return {
    textStream: (async function* () {
      yield text;
    })(),
    finishReason: Promise.resolve(finishReason),
  };
}

const writer = { write: vi.fn(), merge: vi.fn(), onError: undefined };

const ctx = (overrides: Record<string, unknown> = {}) => ({
  userId: "session-user",
  pageJobId: "job-1",
  model: { id: "fake-model" } as any,
  provider: "ollama",
  modelName: "qwen3.5:9b",
  writer: writer as any,
  guard: { running: false, elapsedMs: 0 },
  ...overrides,
});

const execute = (agentTool: any, input: any) =>
  agentTool.execute(input, { toolCallId: "call-1", messages: [] });

const mockDraft = (draft: unknown = DRAFT) => {
  streamText.mockReset();
  streamText.mockImplementationOnce(() => textStreamOf(JSON.stringify(draft)));
};

describe("generate_cv agent tool", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    findJob.mockResolvedValue({
      status: "ok",
      job: {
        id: "job-1",
        descriptionCompleteness: "full",
        matchData: MATCH_DATA,
        JobTitle: { label: "Senior Backend Engineer" },
        Company: { label: "Northwind Cloud" },
      },
    });
    findMaster.mockResolvedValue({
      status: "ok",
      resume: MASTER,
      source: "default",
      ambiguousTitle: false,
    });
    preResume.mockResolvedValue({
      success: true,
      data: { normalizedText: RESUME_TEXT, metadata: {}, isValid: true },
    });
    preJob.mockResolvedValue({
      success: true,
      data: { normalizedText: JOB_TEXT, metadata: {}, isValid: true },
    });
    mockDraft();
    save.mockResolvedValue(SAVED);
  });

  it("has no approval gate", () => {
    expect(buildGenerateCvTool(ctx()).needsApproval).toBeUndefined();
  });

  it("is registered in the tool registry", async () => {
    const { buildAgentTools } = await import("@/lib/agent/tools");
    const tools = buildAgentTools({
      ...ctx(),
      pageContext: { jobId: "job-1" },
    } as any);
    expect(Object.keys(tools)).toContain("generate_cv");
  });

  it("passes the session userId and page job id, never model input", async () => {
    await execute(buildGenerateCvTool(ctx()), {
      userId: "attacker-user",
      jobId: "someone-elses-job",
    });
    expect(findJob).toHaveBeenCalledWith("session-user", "job-1");
  });

  it("returns no_job without generating when no job is in page context", async () => {
    findJob.mockResolvedValue({ status: "no_job" });
    const result = await execute(
      buildGenerateCvTool(ctx({ pageJobId: undefined })),
      {},
    );
    expect(result).toEqual({ status: "no_job" });
    expect(streamText).not.toHaveBeenCalled();
    expect(save).not.toHaveBeenCalled();
  });

  it("refuses a title-only job without generating", async () => {
    findJob.mockResolvedValue({
      status: "ok",
      job: {
        id: "job-1",
        descriptionCompleteness: "title-only",
        JobTitle: { label: "Senior Backend Engineer" },
        Company: { label: "Northwind Cloud" },
      },
    });
    const result = await execute(buildGenerateCvTool(ctx()), {});
    expect(result).toEqual({
      status: "no_description",
      jobTitle: "Senior Backend Engineer",
    });
    expect(streamText).not.toHaveBeenCalled();
  });

  it("uses the master/default resume when no title is named and forwards only a named title", async () => {
    await execute(buildGenerateCvTool(ctx()), {});
    expect(findMaster).toHaveBeenCalledWith("session-user", { title: undefined });

    await execute(buildGenerateCvTool(ctx()), {
      resumeId: "someone-elses-resume",
      resumeTitle: "Platform CV",
    });
    expect(findMaster).toHaveBeenLastCalledWith("session-user", {
      title: "Platform CV",
    });
  });

  it("returns no_resumes / needs_selection / unreadable without generating", async () => {
    findMaster.mockResolvedValue({ status: "no_resumes" });
    expect(await execute(buildGenerateCvTool(ctx()), {})).toEqual({
      status: "no_resumes",
    });
    expect(streamText).not.toHaveBeenCalled();

    findMaster.mockResolvedValue({
      status: "needs_selection",
      resumes: [{ id: "r1", title: "Master CV" }],
    });
    expect(await execute(buildGenerateCvTool(ctx()), {})).toEqual({
      status: "needs_selection",
      resumes: [{ id: "r1", title: "Master CV" }],
    });

    findMaster.mockResolvedValue({
      status: "ok",
      resume: MASTER,
      source: "default",
      ambiguousTitle: false,
    });
    preResume.mockResolvedValue({ success: false, error: { message: "too short" } });
    expect(await execute(buildGenerateCvTool(ctx()), {})).toMatchObject({
      status: "unreadable",
      what: "resume",
      title: "Master CV (Senior Backend)",
    });
    expect(streamText).not.toHaveBeenCalled();
  });

  it("generates with the tailored-CV prompt, match guidance, temperature, numCtx and no think", async () => {
    await execute(buildGenerateCvTool(ctx()), {});
    expect(streamText).toHaveBeenCalledTimes(1);
    const args = streamText.mock.calls[0][0];
    expect(args.system).toBe(TAILORED_CV_SYSTEM_PROMPT);
    expect(args.prompt).toBe(
      buildTailoredCvPrompt(
        RESUME_TEXT,
        JOB_TEXT,
        "## Keywords\n- Laravel\n\n## Tailoring Tips\n- Lead with API work.",
      ),
    );
    expect(args.temperature).toBe(TEMPERATURES.FEEDBACK);
    expect(args.providerOptions.ollama.options.num_ctx).toBe(
      APP_CONSTANTS.AI_OLLAMA_NUM_CTX,
    );
    expect(args.providerOptions.ollama.think).toBeUndefined();
    expect(args.abortSignal).toBeDefined();
  });

  it("does not stream raw JSON tokens to the transcript", async () => {
    await execute(buildGenerateCvTool(ctx()), {});
    expect(writer.write).not.toHaveBeenCalled();
  });

  it("strips reasoning before parsing the JSON draft", async () => {
    const think = (value: string) =>
      "\u003cthink\u003e" + value + "\u003c/think\u003e";
    streamText.mockReset();
    streamText.mockImplementationOnce(() =>
      textStreamOf(
        think("planning the CV") + "```json\n" + JSON.stringify(DRAFT) + "\n```",
      ),
    );
    const result: any = await execute(buildGenerateCvTool(ctx()), {});
    expect(result.status).toBe("ok");
    expect(result.headline).toBe(DRAFT.headline);
  });

  it("saves the draft against the page job and the resolved master resume", async () => {
    await execute(buildGenerateCvTool(ctx()), {});
    expect(save).toHaveBeenCalledWith({
      jobId: "job-1",
      masterResumeId: "master-1",
      draft: expect.objectContaining({
        headline: DRAFT.headline,
        summary: DRAFT.summary,
      }),
    });
  });

  it("returns a structured preview built from the master roles with filtered skills", async () => {
    const result: any = await execute(buildGenerateCvTool(ctx()), {});
    expect(result).toMatchObject({
      status: "ok",
      jobId: "job-1",
      jobTitle: "Senior Backend Engineer",
      company: "Northwind Cloud",
      masterResumeId: "master-1",
      masterResumeTitle: "Master CV (Senior Backend)",
      resumeId: "resume-1",
      resumeTitle: "CV — Northwind Cloud",
      saved: true,
      headline: DRAFT.headline,
      summary: DRAFT.summary,
      skills: ["Laravel", "PHP"],
    });
    expect(result.experience).toEqual([
      {
        title: "Senior Backend Engineer",
        company: "Northwind Health",
        period: "Nov 2025 – Oct 2026",
        intro: "Health platform context.",
        bullets: ["Built the Laravel 12 API"],
      },
      {
        title: "Backend Developer",
        company: "Acme Logistics",
        period: "Mar 2025 – Oct 2025",
        intro: "Logistics context.",
        bullets: ["Built dispatch planning"],
      },
    ]);
    expect(JSON.stringify(result)).not.toContain(RESUME_TEXT);
    expect(JSON.stringify(result)).not.toContain(JOB_TEXT);
  });

  it("falls back to the master role's own content when the model omits an experience entry", async () => {
    mockDraft({
      ...DRAFT,
      experience: [{ intro: "New intro", bullets: ["New bullet"] }],
    });
    const result: any = await execute(buildGenerateCvTool(ctx()), {});
    expect(result.experience[1]).toMatchObject({
      title: "Backend Developer",
      intro: "Logistics context.",
      bullets: [],
    });
  });

  it("reports save failures instead of hiding them", async () => {
    save.mockResolvedValue({ success: false, message: "Database is locked." });
    const result: any = await execute(buildGenerateCvTool(ctx()), {});
    expect(result.status).toBe("ok");
    expect(result.saved).toBe(false);
    expect(result.saveError).toBe("Database is locked.");
    expect(result.resumeId).toBeUndefined();
  });

  it("reports busy, incomplete, failed[status] and malformed output without saving", async () => {
    const busy = await execute(
      buildGenerateCvTool(ctx({ guard: { running: true, elapsedMs: 0 } })),
      {},
    );
    expect(busy.status).toBe("generation_failed");
    expect(save).not.toHaveBeenCalled();

    streamText.mockReset();
    streamText.mockImplementationOnce(() => textStreamOf("partial", "length"));
    const incomplete: any = await execute(buildGenerateCvTool(ctx()), {});
    expect(incomplete.status).toBe("generation_failed");
    expect(incomplete.reason).toMatch(/stopped|finished|incomplete/i);
    expect(save).not.toHaveBeenCalled();

    streamText.mockReset();
    streamText.mockImplementationOnce(() => ({
      textStream: (async function* () {
        throw new Error("model died");
      })(),
    }));
    const failed: any = await execute(buildGenerateCvTool(ctx()), {});
    expect(failed.status).toBe("generation_failed");
    expect(JSON.stringify(failed)).not.toContain("model died");
    expect(save).not.toHaveBeenCalled();

    streamText.mockReset();
    streamText.mockImplementationOnce(() => textStreamOf("not json at all"));
    const malformed: any = await execute(buildGenerateCvTool(ctx()), {});
    expect(malformed.status).toBe("generation_failed");
    expect(malformed.reason).toMatch(/format/i);
    expect(save).not.toHaveBeenCalled();
  });
});
