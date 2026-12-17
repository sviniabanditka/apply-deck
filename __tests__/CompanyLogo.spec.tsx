import { fireEvent, render, screen } from "@testing-library/react";
import { CompanyLogo } from "@/components/myjobs/CompanyLogo";

describe("CompanyLogo", () => {
  it("renders a deterministic initials monogram when the company has no logo", () => {
    const { rerender } = render(
      <CompanyLogo name="Northstar Business Solutions" className="h-10 w-10" />,
    );
    const first = screen.getByRole("img", { name: "Northstar Business Solutions logo" });
    expect(first).toHaveTextContent("NB");
    const firstClass = first.className;

    rerender(<CompanyLogo name="Northstar Business Solutions" className="h-8 w-8" />);
    const second = screen.getByRole("img", { name: "Northstar Business Solutions logo" });
    expect(second.className).toContain(
      firstClass.split(" ").find((c) => c.startsWith("bg-"))!,
    );
  });

  it("uses the company initials and ignores a parenthetical", () => {
    render(<CompanyLogo name="Globex (via Indeed)" className="h-8 w-8" />);
    expect(screen.getByRole("img", { name: "Globex (via Indeed) logo" })).toHaveTextContent(
      "GL",
    );
  });

  it("renders the real logo when present and falls back to initials on load error", () => {
    render(
      <CompanyLogo
        logoUrl="https://example.com/logo.png"
        name="Acme Corp"
        className="h-10 w-10"
      />,
    );
    const img = screen.getByAltText("Acme Corp logo");
    expect(img).toHaveAttribute("src", "https://example.com/logo.png");
    fireEvent.error(img);
    expect(screen.getByRole("img", { name: "Acme Corp logo" })).toHaveTextContent(
      "AC",
    );
  });
});
