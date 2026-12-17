import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { AgentResultCard } from "@/components/agent/AgentResultCard";
import { AgentApprovalCard } from "@/components/agent/AgentApprovalCard";
import { AgentToolRunningCard } from "@/components/agent/AgentToolRunningCard";

const baseNote = {
  id: "note-uuid-1",
  content: "Call Sarah on Friday",
  createdAt: "2026-12-16T10:00:00.000Z",
  updatedAt: "2026-12-16T10:00:00.000Z",
  edited: false,
};

function resultPart(toolName: string, output: unknown) {
  return {
    type: `tool-${toolName}`,
    toolCallId: "c1",
    state: "output-available",
    input: {},
    output,
  } as any;
}

describe("note result cards", () => {
  it("lists the job's notes with their text and never exposes internal ids", () => {
    const { container } = render(
      <AgentResultCard
        part={resultPart("get_notes", {
          status: "ok",
          jobId: "job-1",
          jobTitle: "Senior Engineer",
          company: "Acme",
          notes: [baseNote],
        })}
      />,
    );

    expect(screen.getByText("Senior Engineer at Acme")).toBeInTheDocument();
    expect(screen.getByText("Call Sarah on Friday")).toBeInTheDocument();
    expect(container.textContent).toMatch(/1 note on Senior Engineer at Acme/i);
    expect(container.textContent).not.toContain(baseNote.id);
  });

  it("reports an empty notes list and a missing job page", () => {
    const { rerender } = render(
      <AgentResultCard
        part={resultPart("get_notes", {
          status: "ok",
          jobId: "job-1",
          jobTitle: "Senior Engineer",
          company: "",
          notes: [],
        })}
      />,
    );
    expect(screen.getByText(/No notes on/i)).toBeInTheDocument();

    rerender(<AgentResultCard part={resultPart("get_notes", { status: "no_job" })} />);
    expect(screen.getByText(/Open the job/i)).toBeInTheDocument();
  });

  it("confirms an added note, links to the job, and reports failures", () => {
    const { rerender } = render(
      <AgentResultCard
        part={resultPart("add_note", {
          status: "ok",
          jobId: "job-1",
          jobTitle: "Senior Engineer",
          company: "Acme",
          note: baseNote,
        })}
      />,
    );

    expect(screen.getByText(/Added a note to/i)).toBeInTheDocument();
    expect(screen.getByText("Call Sarah on Friday")).toBeInTheDocument();
    expect(screen.getByRole("link")).toHaveAttribute(
      "href",
      "/dashboard/myjobs/job-1",
    );

    rerender(
      <AgentResultCard
        part={resultPart("add_note", {
          status: "validation_error",
          message: "Note content cannot be empty.",
        })}
      />,
    );
    expect(screen.getByText(/Could not add the note/i)).toBeInTheDocument();

    rerender(
      <AgentResultCard part={resultPart("add_note", { status: "no_job" })} />,
    );
    expect(screen.getByText(/Open the job/i)).toBeInTheDocument();
  });

  it("confirms an updated note and reports a missing note", () => {
    const { rerender } = render(
      <AgentResultCard
        part={resultPart("update_note", {
          status: "ok",
          jobId: "job-1",
          jobTitle: "Senior Engineer",
          company: "Acme",
          note: { ...baseNote, content: "Call Sarah on Monday", edited: true },
        })}
      />,
    );

    expect(screen.getByText(/Updated a note on/i)).toBeInTheDocument();
    expect(screen.getByText("Call Sarah on Monday")).toBeInTheDocument();

    rerender(
      <AgentResultCard
        part={resultPart("update_note", {
          status: "not_found",
          jobId: "job-1",
          jobTitle: "Senior Engineer",
          company: "Acme",
        })}
      />,
    );
    expect(screen.getByText(/not found/i)).toBeInTheDocument();
  });
});

describe("note approval cards", () => {
  const approvalPart = (toolName: string, input: Record<string, unknown>) =>
    ({
      type: `tool-${toolName}`,
      toolCallId: "c1",
      state: "approval-requested",
      approval: { id: "ap1" },
      input,
    }) as any;

  it("shows the new note text before Confirm saves it", async () => {
    const onRespond = vi.fn();
    render(
      <AgentApprovalCard
        part={approvalPart("add_note", { content: "Recruiter called — follow up Friday" })}
        onRespond={onRespond}
      />,
    );

    expect(screen.getByText(/New note on this job/i)).toBeInTheDocument();
    expect(
      screen.getByText("Recruiter called — follow up Friday"),
    ).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: /confirm/i }));
    expect(onRespond).toHaveBeenCalledWith({ id: "ap1", approved: true });
  });

  it("shows the replacement text for an edited note without an id", () => {
    const { container } = render(
      <AgentApprovalCard
        part={approvalPart("update_note", {
          noteId: "note-uuid-secret",
          content: "Call Sarah on Monday",
        })}
        onRespond={vi.fn()}
      />,
    );

    expect(screen.getByText(/Replace this note's text with/i)).toBeInTheDocument();
    expect(screen.getByText("Call Sarah on Monday")).toBeInTheDocument();
    expect(container.textContent).not.toContain("note-uuid-secret");
  });
});

describe("note running cards", () => {
  const runningPart = (toolName: string) =>
    ({
      type: `tool-${toolName}`,
      toolCallId: "c1",
      state: "input-available",
      input: {},
    }) as any;

  it("labels the three note tools while they run", () => {
    const { rerender } = render(
      <AgentToolRunningCard part={runningPart("get_notes")} />,
    );
    expect(screen.getByText(/Reading this job's notes/i)).toBeInTheDocument();

    rerender(<AgentToolRunningCard part={runningPart("add_note")} />);
    expect(screen.getByText(/Preparing to add a note/i)).toBeInTheDocument();

    rerender(<AgentToolRunningCard part={runningPart("update_note")} />);
    expect(screen.getByText(/Preparing to update the note/i)).toBeInTheDocument();
  });
});
