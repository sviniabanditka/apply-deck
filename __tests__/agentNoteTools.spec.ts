import {
  buildAddNoteTool,
  buildGetNotesTool,
  buildUpdateNoteTool,
} from "@/lib/agent/tools/notes";
import { resolveJobForAgent } from "@/lib/agent/jobLookup";
import prisma from "@/lib/db";
import {
  AGENT_CHAT_TERMINAL_TOOLS,
  agentWriteSettled,
  isWriteTool,
} from "@/models/agent.model";

vi.mock("@/lib/agent/jobLookup", () => ({ resolveJobForAgent: vi.fn() }));
vi.mock("@/lib/db", () => ({
  default: {
    note: {
      findMany: vi.fn(),
      create: vi.fn(),
      findFirst: vi.fn(),
      update: vi.fn(),
    },
  },
}));

const findJob = resolveJobForAgent as unknown as ReturnType<typeof vi.fn>;
const noteDb = (prisma as any).note as {
  findMany: ReturnType<typeof vi.fn>;
  create: ReturnType<typeof vi.fn>;
  findFirst: ReturnType<typeof vi.fn>;
  update: ReturnType<typeof vi.fn>;
};

const job = {
  id: "job-1",
  JobTitle: { label: "Senior Engineer" },
  Company: { label: "Acme" },
};

const ctx = () => ({ userId: "session-user", pageJobId: "job-1" });
const execute = (agentTool: any, input: any) =>
  agentTool.execute(input, { toolCallId: "call-1", messages: [] });

const created = new Date("2026-12-16T10:00:00.000Z");
const edited = new Date("2026-12-16T10:05:00.000Z");

function row(overrides: Record<string, unknown> = {}) {
  return {
    id: "note-1",
    jobId: "job-1",
    userId: "session-user",
    content: "<p>Call <strong>Sarah</strong></p>",
    createdAt: created,
    updatedAt: created,
    ...overrides,
  };
}

describe("get_notes agent tool", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    findJob.mockResolvedValue({ status: "ok", job });
  });

  it("returns the page job's notes as plain text with ids and dates", async () => {
    noteDb.findMany.mockResolvedValue([row({ updatedAt: edited })]);

    const result: any = await execute(
      buildGetNotesTool(ctx()),
      { userId: "attacker-user", jobId: "job-999" },
    );

    expect(findJob).toHaveBeenCalledWith("session-user", "job-1");
    expect(noteDb.findMany).toHaveBeenCalledWith({
      where: { jobId: "job-1", userId: "session-user" },
      orderBy: { createdAt: "desc" },
    });
    expect(result).toEqual({
      status: "ok",
      jobId: "job-1",
      jobTitle: "Senior Engineer",
      company: "Acme",
      notes: [
        {
          id: "note-1",
          content: "Call Sarah",
          createdAt: created.toISOString(),
          updatedAt: edited.toISOString(),
          edited: true,
        },
      ],
    });
  });

  it("returns an empty list for a job with no notes", async () => {
    noteDb.findMany.mockResolvedValue([]);
    const result: any = await execute(buildGetNotesTool(ctx()), {});
    expect(result).toMatchObject({ status: "ok", notes: [] });
  });

  it("returns no_job when the user is not on a job page", async () => {
    findJob.mockResolvedValue({ status: "no_job" });
    const result: any = await execute(
      buildGetNotesTool({ userId: "session-user", pageJobId: undefined }),
      {},
    );
    expect(result).toEqual({ status: "no_job" });
    expect(noteDb.findMany).not.toHaveBeenCalled();
  });

  it("does not leak a database error to the model", async () => {
    noteDb.findMany.mockRejectedValue(new Error("SQLITE_BUSY /var/lib/secret"));
    const result: any = await execute(buildGetNotesTool(ctx()), {});
    expect(result.status).toBe("failed");
    expect(JSON.stringify(result)).not.toContain("SQLITE");
  });
});

describe("add_note agent tool", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    findJob.mockResolvedValue({ status: "ok", job });
    noteDb.create.mockImplementation(async ({ data }: any) =>
      row({ content: data.content }),
    );
  });

  const needsApproval = (input: any) =>
    (buildAddNoteTool(ctx()) as any).needsApproval(input, {
      toolCallId: "call-1",
      messages: [],
    });

  it("always requires approval before writing", () => {
    expect(needsApproval({ content: "Call back Friday" })).toBe(true);
  });

  it("creates the note on the session user and page job, ignoring model ids", async () => {
    const result: any = await execute(buildAddNoteTool(ctx()), {
      content: "Call **Sarah** on Friday",
      userId: "attacker-user",
      jobId: "job-999",
    });

    expect(findJob).toHaveBeenCalledWith("session-user", "job-1");
    expect(noteDb.create).toHaveBeenCalledWith({
      data: {
        jobId: "job-1",
        userId: "session-user",
        content: "<p>Call <strong>Sarah</strong> on Friday</p>",
      },
    });
    expect(result).toMatchObject({
      status: "ok",
      jobId: "job-1",
      jobTitle: "Senior Engineer",
      company: "Acme",
      note: { id: "note-1", content: "Call Sarah on Friday", edited: false },
    });
  });

  it("returns no_job and writes nothing without a page job", async () => {
    findJob.mockResolvedValue({ status: "no_job" });
    const result: any = await execute(
      buildAddNoteTool({ userId: "session-user", pageJobId: undefined }),
      { content: "Call back Friday" },
    );
    expect(result).toEqual({ status: "no_job" });
    expect(noteDb.create).not.toHaveBeenCalled();
  });

  it("rejects empty or whitespace-only content", async () => {
    const empty: any = await execute(buildAddNoteTool(ctx()), { content: "" });
    const blank: any = await execute(buildAddNoteTool(ctx()), {
      content: "   \n  ",
    });
    expect(empty.status).toBe("validation_error");
    expect(blank.status).toBe("validation_error");
    expect(blank.message).toMatch(/cannot be empty/i);
    expect(noteDb.create).not.toHaveBeenCalled();
  });

  it("returns a generic failure and no raw database error", async () => {
    noteDb.create.mockRejectedValue(new Error("FOREIGN KEY constraint at /data/dev.db"));
    const result: any = await execute(buildAddNoteTool(ctx()), {
      content: "Call back Friday",
    });
    expect(result.status).toBe("failed");
    expect(result.message).not.toMatch(/FOREIGN KEY|dev\.db/);
  });
});

describe("update_note agent tool", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    findJob.mockResolvedValue({ status: "ok", job });
    noteDb.findFirst.mockResolvedValue({ id: "note-1" });
    noteDb.update.mockImplementation(async ({ data }: any) =>
      row({ content: data.content, updatedAt: edited }),
    );
  });

  const needsApproval = (input: any) =>
    (buildUpdateNoteTool(ctx()) as any).needsApproval(input, {
      toolCallId: "call-1",
      messages: [],
    });

  it("always requires approval before writing", () => {
    expect(needsApproval({ noteId: "note-1", content: "Updated" })).toBe(true);
  });

  it("scopes the note lookup to the session user and page job", async () => {
    const result: any = await execute(buildUpdateNoteTool(ctx()), {
      noteId: "note-1",
      content: "Call **Sarah** on Monday",
      userId: "attacker-user",
      jobId: "job-999",
    });

    expect(findJob).toHaveBeenCalledWith("session-user", "job-1");
    expect(noteDb.findFirst).toHaveBeenCalledWith({
      where: { id: "note-1", jobId: "job-1", userId: "session-user" },
      select: { id: true },
    });
    expect(noteDb.update).toHaveBeenCalledWith({
      where: { id: "note-1" },
      data: { content: "<p>Call <strong>Sarah</strong> on Monday</p>" },
    });
    expect(result).toMatchObject({
      status: "ok",
      jobId: "job-1",
      jobTitle: "Senior Engineer",
      company: "Acme",
      note: { id: "note-1", content: "Call Sarah on Monday", edited: true },
    });
  });

  it("returns not_found without updating when the note is not on this job", async () => {
    noteDb.findFirst.mockResolvedValue(null);
    const result: any = await execute(buildUpdateNoteTool(ctx()), {
      noteId: "note-of-another-job",
      content: "Updated",
    });
    expect(result).toMatchObject({
      status: "not_found",
      jobId: "job-1",
      jobTitle: "Senior Engineer",
      company: "Acme",
    });
    expect(noteDb.update).not.toHaveBeenCalled();
  });

  it("returns no_job without querying notes when no job page is open", async () => {
    findJob.mockResolvedValue({ status: "no_job" });
    const result: any = await execute(
      buildUpdateNoteTool({ userId: "session-user" }),
      { noteId: "note-1", content: "Updated" },
    );
    expect(result).toEqual({ status: "no_job" });
    expect(noteDb.findFirst).not.toHaveBeenCalled();
  });

  it("rejects a missing noteId or empty content", async () => {
    const missing: any = await execute(buildUpdateNoteTool(ctx()), {
      noteId: "   ",
      content: "Updated",
    });
    const empty: any = await execute(buildUpdateNoteTool(ctx()), {
      noteId: "note-1",
      content: "  ",
    });
    expect(missing.status).toBe("validation_error");
    expect(missing.message).toMatch(/noteId/i);
    expect(empty.status).toBe("validation_error");
    expect(noteDb.findFirst).not.toHaveBeenCalled();
  });

  it("returns a generic failure and no raw database error", async () => {
    noteDb.findFirst.mockRejectedValue(new Error("database locked at /data/dev.db"));
    const result: any = await execute(buildUpdateNoteTool(ctx()), {
      noteId: "note-1",
      content: "Updated",
    });
    expect(result.status).toBe("failed");
    expect(result.message).not.toMatch(/database locked|dev\.db/);
  });
});

describe("note write stop rule", () => {
  const call = [{ toolName: "add_note" }];

  it("settles while waiting on approval and after a successful save", () => {
    expect(
      agentWriteSettled("add_note", { toolCalls: call, toolResults: [] }),
    ).toBe(true);
    expect(
      agentWriteSettled("add_note", {
        toolCalls: call,
        toolResults: [{ toolName: "add_note", output: { status: "ok" } }],
      }),
    ).toBe(true);
  });

  it("keeps the turn open for retryable errors and invalid calls", () => {
    for (const status of ["no_job", "not_found", "validation_error", "failed"]) {
      expect(
        agentWriteSettled("add_note", {
          toolCalls: call,
          toolResults: [{ toolName: "add_note", output: { status } }],
        }),
      ).toBe(false);
    }
    expect(
      agentWriteSettled("add_note", {
        toolCalls: [{ toolName: "add_note", invalid: true }],
        toolResults: [],
      }),
    ).toBe(false);
  });

  it("registers note writes as write tools and terminal tools", () => {
    expect(isWriteTool("add_note")).toBe(true);
    expect(isWriteTool("update_note")).toBe(true);
    expect(isWriteTool("get_notes")).toBe(false);
    expect([...AGENT_CHAT_TERMINAL_TOOLS]).toEqual(
      expect.arrayContaining(["add_note", "update_note"]),
    );
    expect([...AGENT_CHAT_TERMINAL_TOOLS]).not.toContain("get_notes");
  });
});
