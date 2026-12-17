import { buildAtsReport, extractTerms } from "@/lib/documents/ats";

describe("documents.ats", () => {
  it("keeps content terms and drops stopwords", () => {
    const terms = extractTerms(
      "We are looking for a backend engineer with PHP and Laravel experience",
    );
    expect(terms).toContain("php");
    expect(terms).toContain("laravel");
    expect(terms).not.toContain("the");
    expect(terms).not.toContain("experience");
  });

  it("scores posting coverage against the document text", () => {
    const posting =
      "Senior PHP engineer. Required: Laravel, MySQL, Redis, Kubernetes.";
    const report = buildAtsReport(
      posting,
      "Senior PHP engineer with Laravel and MySQL. Built dashboards.",
    );

    expect(report.postingTerms).toBeGreaterThan(0);
    expect(report.matched).toEqual(
      expect.arrayContaining(["php", "laravel", "mysql"]),
    );
    expect(report.missing).toEqual(
      expect.arrayContaining(["redis", "kubernetes"]),
    );
    expect(report.score).toBeGreaterThan(0);
    expect(report.score).toBeLessThan(100);
  });

  it("is a full match when the document repeats the posting", () => {
    const posting = "Go microservices with RabbitMQ";
    const report = buildAtsReport(posting, posting);
    expect(report.missing).toEqual([]);
    expect(report.score).toBe(100);
  });

  it("returns 100 for an empty posting", () => {
    expect(buildAtsReport("", "anything").score).toBe(100);
  });
});
