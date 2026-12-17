import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { JobDescriptionTab } from "@/components/myjobs/job-details/JobDescriptionTab";

vi.mock("@/components/TipTapContentViewer", () => ({
  TipTapContentViewer: ({ content }: { content: string }) => (
    <div data-testid="description-content" dangerouslySetInnerHTML={{ __html: content }} />
  ),
}));

describe("JobDescriptionTab", () => {
  it("renders the description and opens the original posting in a new tab", () => {
    render(
      <JobDescriptionTab
        description="<p>Build things</p>"
        jobUrl="https://example.com/jobs/1"
      />,
    );
    expect(screen.getByText("Job description")).toBeInTheDocument();
    expect(screen.getByTestId("description-content")).toHaveTextContent("Build things");
    expect(
      screen.getByRole("link", { name: /open original posting/i }),
    ).toHaveAttribute("href", "https://example.com/jobs/1");
    expect(
      screen.queryByRole("button", { name: /show full description/i }),
    ).not.toBeInTheDocument();
  });

  it("collapses long descriptions behind a Show full description toggle", async () => {
    const long = `<p>${"word ".repeat(400)}</p>`;
    render(<JobDescriptionTab description={long} />);

    const toggle = screen.getByRole("button", {
      name: /show full description/i,
    });
    await userEvent.click(toggle);
    expect(
      screen.getByRole("button", { name: /show less/i }),
    ).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: /show less/i }));
    expect(
      screen.getByRole("button", { name: /show full description/i }),
    ).toBeInTheDocument();
  });

  it("shows a friendly empty state when no description is saved", () => {
    render(<JobDescriptionTab description="" />);
    expect(screen.getByText(/no description was saved/i)).toBeInTheDocument();
  });
});
