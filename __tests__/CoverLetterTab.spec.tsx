import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { CoverLetterTab } from "@/components/myjobs/job-details/CoverLetterTab";
import type { ContactInfo, CoverLetter } from "@/models/profile.model";

vi.mock("@/components/TipTapContentViewer", () => ({
  TipTapContentViewer: ({ content }: { content: string }) => (
    <div data-testid="letter-content" dangerouslySetInnerHTML={{ __html: content }} />
  ),
}));

vi.mock("@/components/profile/CoverLetterExportDialog", () => ({
  CoverLetterExportDialog: ({
    open,
    letter,
  }: {
    open: boolean;
    letter: { title: string; content: string } | null;
  }) =>
    open && letter ? (
      <div data-testid="export-dialog" data-title={letter.title} />
    ) : null,
}));

const contactInfo = { firstName: "Ada", lastName: "Lovelace" } as ContactInfo;

const english: CoverLetter = {
  id: "cl-en",
  title: "Product Engineer - Honeytech (English)",
  content: "<p>Dear Hiring Manager,</p>",
  language: "en",
  createdAt: new Date("2026-12-16T12:00:00Z"),
  updatedAt: new Date("2026-12-16T12:00:00Z"),
};

const ukrainian: CoverLetter = {
  id: "cl-uk",
  title: "Product Engineer - Honeytech (Українська)",
  content: "<p>Шановний Hiring Manager,</p>",
  language: "uk",
  createdAt: new Date("2026-12-16T12:00:01Z"),
  updatedAt: new Date("2026-12-16T12:00:01Z"),
};

describe("CoverLetterTab", () => {
  it("shows the empty state and generates when nothing is linked", async () => {
    const onGenerate = vi.fn();
    render(<CoverLetterTab letters={[]} onGenerate={onGenerate} contactInfo={contactInfo} />);

    expect(screen.getByText(/no cover letter yet/i)).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: /generate cover letter/i }));
    expect(onGenerate).toHaveBeenCalledTimes(1);
  });

  it("disables generation when blocked", () => {
    render(
      <CoverLetterTab
        letters={[]}
        onGenerate={vi.fn()}
        blockedReason="Add a job description first"
      />,
    );
    expect(
      screen.getByRole("button", { name: /generate cover letter/i }),
    ).toBeDisabled();
  });

  it("lists multiple variants with language badges and renders each body", () => {
    render(
      <CoverLetterTab
        letters={[ukrainian, english]}
        onGenerate={vi.fn()}
        contactInfo={contactInfo}
      />,
    );

    expect(screen.getByText(/2 cover letters/i)).toBeInTheDocument();
    expect(screen.getAllByTestId("cover-letter-card")).toHaveLength(2);
    expect(screen.getByText("English")).toBeInTheDocument();
    expect(screen.getByText("Українська")).toBeInTheDocument();
    expect(screen.getByText("Dear Hiring Manager,")).toBeInTheDocument();
    expect(screen.getByText("Шановний Hiring Manager,")).toBeInTheDocument();
  });

  it("opens the PDF export dialog for the chosen letter", async () => {
    render(
      <CoverLetterTab
        letters={[english, ukrainian]}
        onGenerate={vi.fn()}
        contactInfo={contactInfo}
      />,
    );

    expect(screen.queryByTestId("export-dialog")).not.toBeInTheDocument();
    const ukCard = screen
      .getAllByTestId("cover-letter-card")
      .find((card) => within(card).queryByText("Українська"))!;
    await userEvent.click(
      within(ukCard).getByRole("button", { name: /export .* to pdf/i }),
    );
    expect(screen.getByTestId("export-dialog")).toHaveAttribute(
      "data-title",
      ukrainian.title,
    );
  });

  it("generates another pair even when letters already exist", async () => {
    const onGenerate = vi.fn();
    render(
      <CoverLetterTab
        letters={[english, ukrainian]}
        onGenerate={onGenerate}
        contactInfo={contactInfo}
      />,
    );
    await userEvent.click(
      screen.getByRole("button", { name: /generate new pair/i }),
    );
    expect(onGenerate).toHaveBeenCalledTimes(1);
  });
});
