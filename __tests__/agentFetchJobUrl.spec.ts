import {
  extractJobPage,
  extractJobPosting,
  fetchJobPage,
  isFetchableUrl,
} from "@/lib/agent/fetchPage";

const jobHtml = `<!doctype html><html><head><title>Senior PHP Engineer - Avenga</title>
<script type="application/ld+json">
{"@context":"https://schema.org/","@type":"JobPosting","title":"Senior PHP Engineer",
 "datePosted":"2026-12-09T09:31:55+01:00","employmentType":"FULL_TIME",
 "hiringOrganization":{"@type":"Organization","name":"Avenga"},
 "jobLocation":{"@type":"Place","address":{"@type":"PostalAddress","addressLocality":"Ukraine","addressCountry":"UA"}},
 "description":"<p>Build <strong>healthcare</strong> platforms.</p><p>Laravel and PHP 8.</p><p>Own the backend services end to end, from data model to deployment.</p>"}
</script></head>
<body><nav>Menu</nav><p>Noise text</p></body></html>`;

describe("agent fetchPage", () => {
  it("blocks local network targets and non-http URLs", () => {
    expect(isFetchableUrl("https://career.avenga.com/jobs/1")).toBe(true);
    expect(isFetchableUrl("http://localhost:3737/dashboard")).toBe(false);
    expect(isFetchableUrl("http://127.0.0.1:4096/api/info")).toBe(false);
    expect(isFetchableUrl("http://192.168.1.10/")).toBe(false);
    expect(isFetchableUrl("http://10.0.0.5/")).toBe(false);
    expect(isFetchableUrl("ftp://example.com/file")).toBe(false);
    expect(isFetchableUrl("not a url")).toBe(false);
  });

  it("extracts schema.org JobPosting fields from JSON-LD", () => {
    const posting: any = extractJobPosting(jobHtml);
    expect(posting?.title).toBe("Senior PHP Engineer");

    const page = extractJobPage(jobHtml, "https://career.avenga.com/jobs/1");
    expect(page).toMatchObject({
      ok: true,
      title: "Senior PHP Engineer - Avenga",
      company: "Avenga",
      jobTitle: "Senior PHP Engineer",
      location: "Ukraine, UA",
      employmentType: "FULL_TIME",
    });
    expect(page.description).toContain("Build healthcare platforms.");
    expect(page.text).toContain("Laravel and PHP 8.");
  });

  it("falls back to readable body text without JSON-LD", () => {
    const html = `<html><head><title>Plain job</title></head><body>
      <header>Site header</header>
      <main><h1>Backend Developer</h1><p>${"Build APIs and services. ".repeat(10)}</p></main>
      <footer>Footer</footer></body></html>`;
    const page = extractJobPage(html, "https://example.com/job");
    expect(page.title).toBe("Plain job");
    expect(page.text).toContain("Backend Developer");
    expect(page.text).not.toContain("Site header");
    expect(page.company).toBeUndefined();
  });

  it("reports failure for an unfetchable URL without touching the network", async () => {
    const page = await fetchJobPage("http://127.0.0.1:4096/api/info");
    expect(page.ok).toBe(false);
    expect(page.error).toMatch(/public http/i);
  });

  it("fetches and extracts a remote page", async () => {
    const originalFetch = globalThis.fetch;
    globalThis.fetch = (async () =>
      ({
        ok: true,
        status: 200,
        url: "https://example.com/jobs/1",
        text: async () => jobHtml,
      }) as any) as typeof fetch;
    try {
      const page = await fetchJobPage("https://example.com/jobs/1");
      expect(page.ok).toBe(true);
      expect(page.company).toBe("Avenga");
      expect(page.description).toContain("healthcare");
    } finally {
      globalThis.fetch = originalFetch;
    }
  });
});
