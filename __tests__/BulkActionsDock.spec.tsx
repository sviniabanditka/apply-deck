import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { BulkActionsDock } from "@/components/myjobs/jobs-container/BulkActionsDock";

const statuses = [
  { id: "1", label: "Applied", value: "applied" },
  { id: "2", label: "Interview", value: "interview" },
];

describe("BulkActionsDock", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("renders nothing when no jobs are selected", () => {
    const { container } = render(
      <BulkActionsDock
        count={0}
        statuses={statuses}
        isPending={false}
        onChangeStatus={vi.fn()}
        onDelete={vi.fn()}
        onClear={vi.fn()}
      />,
    );
    expect(container).toBeEmptyDOMElement();
  });

  it("shows the selected count and clears the selection", async () => {
    const onClear = vi.fn();
    render(
      <BulkActionsDock
        count={3}
        statuses={statuses}
        isPending={false}
        onChangeStatus={vi.fn()}
        onDelete={vi.fn()}
        onClear={onClear}
      />,
    );

    expect(screen.getByText("3 selected")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Clear selection" }));
    expect(onClear).toHaveBeenCalledTimes(1);
  });

  it("applies a status to the selection from the status menu", async () => {
    const onChangeStatus = vi.fn();
    render(
      <BulkActionsDock
        count={2}
        statuses={statuses}
        isPending={false}
        onChangeStatus={onChangeStatus}
        onDelete={vi.fn()}
        onClear={vi.fn()}
      />,
    );

    await userEvent.click(screen.getByRole("button", { name: /Change status/ }));
    await userEvent.click(screen.getByRole("menuitem", { name: "Interview" }));
    expect(onChangeStatus).toHaveBeenCalledWith(statuses[1]);
  });

  it("asks for confirmation before deleting the selection", async () => {
    const onDelete = vi.fn();
    render(
      <BulkActionsDock
        count={4}
        statuses={statuses}
        isPending={false}
        onChangeStatus={vi.fn()}
        onDelete={onDelete}
        onClear={vi.fn()}
      />,
    );

    await userEvent.click(screen.getByRole("button", { name: /Delete/ }));
    expect(
      screen.getByText("Delete 4 selected jobs?"),
    ).toBeInTheDocument();
    expect(onDelete).not.toHaveBeenCalled();

    await userEvent.click(screen.getByRole("button", { name: "Delete" }));
    expect(onDelete).toHaveBeenCalledTimes(1);
  });
});
