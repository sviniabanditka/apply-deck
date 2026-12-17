import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import MyJobsTable from "@/components/myjobs/MyJobsTable";
import MyJobsGrid from "@/components/myjobs/MyJobsGrid";
import type { JobResponse, JobStatus } from "@/models/job.model";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock("@/components/agent/AgentChatProvider", () => ({
  useAgentChat: () => ({ busy: false }),
}));

window.HTMLElement.prototype.scrollIntoView = vi.fn();
window.HTMLElement.prototype.hasPointerCapture = vi.fn();
window.HTMLElement.prototype.releasePointerCapture = vi.fn();

const statuses: JobStatus[] = [
  { id: "1", label: "Applied", value: "applied" },
  { id: "2", label: "Interview", value: "interview" },
];

function makeJob(id: string, title: string): JobResponse {
  return {
    id,
    userId: "user-1",
    JobTitle: { id: id + "t", label: title, value: title.toLowerCase() },
    Company: { id: "c1", label: "Acme Corp", value: "acme corp", logoUrl: "" },
    Status: statuses[0],
    Location: { id: "l1", label: "Remote", value: "remote" },
    JobSource: { id: "s1", label: "Indeed", value: "indeed" },
    jobType: "FT",
    createdAt: new Date("2024-06-01"),
    appliedDate: new Date("2024-06-01"),
    dueDate: new Date("2099-01-01"),
    salaryRange: "",
    description: "",
    jobUrl: "",
    applied: true,
  } as JobResponse;
}

const jobs = [makeJob("job-1", "Backend Engineer"), makeJob("job-2", "Frontend Engineer")];
const baseProps = {
  jobStatuses: statuses,
  deleteJob: vi.fn(),
  editJob: vi.fn(),
  onChangeJobStatus: vi.fn(),
  onAddNote: vi.fn(),
};

describe("bulk selection", () => {
  it("renders row checkboxes and select-all in the table", async () => {
    const onToggleSelected = vi.fn();
    const onToggleSelectAll = vi.fn();
    render(
      <MyJobsTable
        {...baseProps}
        jobs={jobs}
        sort={null}
        onSort={vi.fn()}
        selectedIds={new Set(["job-1"])}
        onToggleSelected={onToggleSelected}
        onToggleSelectAll={onToggleSelectAll}
        allSelected={false}
      />,
    );

    const rowCheckbox = screen.getByLabelText("Select Backend Engineer");
    expect(rowCheckbox).toBeChecked();
    expect(screen.getByLabelText("Select Frontend Engineer")).not.toBeChecked();

    await userEvent.click(rowCheckbox);
    expect(onToggleSelected).toHaveBeenCalledWith("job-1");

    await userEvent.click(screen.getByLabelText("Select all loaded jobs"));
    expect(onToggleSelectAll).toHaveBeenCalled();
  });

  it("renders checkboxes on job cards", async () => {
    const onToggleSelected = vi.fn();
    render(
      <MyJobsGrid
        {...baseProps}
        jobs={jobs}
        selectedIds={new Set(["job-2"])}
        onToggleSelected={onToggleSelected}
      />,
    );

    expect(screen.getByLabelText("Select Frontend Engineer")).toBeChecked();
    await userEvent.click(screen.getByLabelText("Select Backend Engineer"));
    expect(onToggleSelected).toHaveBeenCalledWith("job-1");
  });
});
