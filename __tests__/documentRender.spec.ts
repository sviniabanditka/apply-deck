// @vitest-environment node
import { renderDocumentPdf } from "@/lib/documents/render";
import { extractPdfText } from "@/lib/documents/pdfText";
import { buildAtsReport } from "@/lib/documents/ats";

const profile = {
  fullName: "Jane Doe",
  email: "jane@example.com",
  phone: "+15555550100",
  location: "Kyiv, Ukraine",
};

describe("documents.render", () => {
  it("renders a CV draft to a readable PDF", async () => {
    const pdf = await renderDocumentPdf(
      {
        kind: "cv",
        headline: "Backend engineer",
        summary: "10 years of PHP",
        experience: [
          {
            title: "Senior Backend",
            company: "Acme",
            period: "2020 - 2026",
            bullets: ["Built a search engine", "Led 5 people"],
          },
        ],
        skills: ["PHP", "Laravel", "MySQL"],
        education: ["Master, Computer Engineering"],
      },
      profile,
    );

    expect(pdf.subarray(0, 4).toString()).toBe("%PDF");
    const text = await extractPdfText(new Uint8Array(pdf));
    expect(text).toContain("Jane Doe");
    expect(text).toContain("Built a search engine");
    expect(text).toContain("Laravel");

    const report = buildAtsReport("PHP Laravel MySQL Kubernetes", text);
    expect(report.matched).toEqual(
      expect.arrayContaining(["php", "laravel", "mysql"]),
    );
    expect(report.missing).toContain("kubernetes");
  });

  it("renders a cover letter draft", async () => {
    const pdf = await renderDocumentPdf(
      {
        kind: "cover-letter",
        greeting: "Dear hiring team,",
        paragraphs: ["I am applying.", "Here is why."],
        closing: "Best regards, Jane",
      },
      profile,
    );

    expect(pdf.subarray(0, 4).toString()).toBe("%PDF");
    const text = await extractPdfText(new Uint8Array(pdf));
    expect(text).toContain("Dear hiring team,");
    expect(text).toContain("Here is why.");
  });
});
