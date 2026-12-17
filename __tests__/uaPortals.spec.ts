import { parseDouCards, parseDouDetail, parseDouShortDate, buildDouSearchUrl } from "@/lib/scraper/portals/dou";
import { parseDjinniCards, parseDjinniDetail, buildDjinniSearchUrl } from "@/lib/scraper/portals/djinni";
import { parseJobicoFeed, filterJobicoJobs } from "@/lib/scraper/portals/jobico";
import { looksBlocked, parseAnchorJobs } from "@/lib/scraper/portals/html";
import { workUaProvider } from "@/lib/scraper/portals/ua-generic";

const douHtml = `
<ul>
<li class="l-vacancy">
  <div class="date">10 грудня</div>
  <div class="title">
    <a class="vt" href="https://jobs.dou.ua/companies/acme/vacancies/123/">PHP Developer</a>&nbsp;<strong>в&nbsp;<a class="company" href="https://jobs.dou.ua/companies/acme/vacancies/"><img alt="" class="f-i" src="x.png">&nbsp;Acme</a></strong>
    <span class="salary">до&nbsp;$5200</span>
    <span class="cities bi bi-geo-alt-fill"> Київ</span>
  </div>
  <div class="sh-info">We need a PHP developer for high-load services.</div>
</li>
</ul>`;

const douDetail = `
<div class="l-vacancy" itemprop="description">
  <div class="b-typo vacancy-section"><p><b>About the role</b></p><p>Build things.</p></div>
</div>`;

const djinniHtml = `
<ul class="list-unstyled list-jobs">
<div id="job-item-686400" class="job-item py-2 border-bottom">
  <a href="/jobs/686400-senior-big-data-engineer-azure-/" class="job_item__header-link">
    <h2 class="job-item__position fs-4 m-0">Senior Big Data Engineer (Azure)</h2>
  </a>
  <span class="fs-5 text-secondary fw-medium">EPAM Systems</span>
  <span class="js-truncated-text">Our customer is a leader in beauty retail.</span>
</div>
</ul>`;

const djinniDetail = `
<script type="application/ld+json">{"@context":"https://schema.org/","@type":"JobPosting","description":"<p>Build <b>bridges</b></p>","datePosted":"2026-12-01","employmentType":"full_time","jobLocation":{"@type":"Place","address":{"@type":"PostalAddress","addressLocality":"Kyiv"}}}</script>`;

const jobicoFeed = `<?xml version="1.0"?><source><publisher>Jobico</publisher>
<job><id>1</id><link>https://jobico.io/jobs/php-dev-acme-1</link><title>PHP Developer &amp; Lead</title><company>Acme</company><employmenttype>full-time</employmenttype><locationtype>remote</locationtype><date>2026-12-10T10:00:00.000Z</date><description><![CDATA[<p>Need <strong>PHP</strong> now</p>]]></description></job>
<job><id>2</id><link>https://jobico.io/jobs/designer-beta-2</link><title>Product Designer</title><company>Beta</company><employmenttype>full-time</employmenttype><locationtype>Kyiv</locationtype><date>2026-01-01T10:00:00.000Z</date><description><![CDATA[<p>Figma work</p>]]></description></job>
</source>`;

describe("ua portal parsers", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("builds DOU/Djinni search urls", () => {
    expect(buildDouSearchUrl({ keywords: "PHP Laravel" })).toContain(
      "jobs.dou.ua/vacancies/?search=PHP+Laravel",
    );
    expect(buildDjinniSearchUrl({ keywords: "PHP" })).toContain(
      "djinni.co/jobs/?keywords=PHP",
    );
  });

  it("parses DOU listing cards", () => {
    const cards = parseDouCards(douHtml);
    expect(cards).toHaveLength(1);
    expect(cards[0]).toMatchObject({
      title: "PHP Developer",
      company: "Acme",
      location: "Київ",
      salary: "до $5200",
    });
    expect(cards[0].snippet).toContain("high-load");
    expect(cards[0].postedDate).toMatch(/^2026-12-10/);
  });

  it("parses the DOU short date with year rollover", () => {
    expect(parseDouShortDate("10 грудня", new Date(2026, 0, 15))).toBe(
      "2025-12-10T00:00:00.000Z",
    );
    expect(parseDouShortDate("3 січня", new Date(2026, 5, 1))).toMatch(/^2026-01-03/);
    expect(parseDouShortDate("no date")).toBeUndefined();
  });

  it("extracts DOU detail description text", () => {
    expect(parseDouDetail(douDetail)).toContain("Build things.");
  });

  it("parses Djinni listing cards", () => {
    const cards = parseDjinniCards(djinniHtml);
    expect(cards).toHaveLength(1);
    expect(cards[0]).toMatchObject({
      id: "686400",
      title: "Senior Big Data Engineer (Azure)",
      company: "EPAM Systems",
      url: "https://djinni.co/jobs/686400-senior-big-data-engineer-azure-/",
    });
    expect(cards[0].snippet).toContain("beauty retail");
  });

  it("parses Djinni JSON-LD detail", () => {
    const detail = parseDjinniDetail(djinniDetail);
    expect(detail.description).toContain("Build bridges");
    expect(detail.location).toBe("Kyiv");
    expect(detail.postedDate).toBe("2026-12-01");
  });

  it("parses and filters the Jobico feed", () => {
    const jobs = parseJobicoFeed(jobicoFeed);
    expect(jobs).toHaveLength(2);
    expect(jobs[0]).toMatchObject({
      title: "PHP Developer & Lead",
      company: "Acme",
      isRemote: true,
      workplaceType: "remote",
    });
    expect(jobs[0].description).toContain("Need PHP now");
    expect(jobs[1].location).toBe("Kyiv");

    const filtered = filterJobicoJobs(jobs, {
      keywords: "php",
      remote: "remote",
      jobageDays: 30,
    }, new Date("2026-12-11T00:00:00Z"));
    expect(filtered.map((job) => job.title)).toEqual(["PHP Developer & Lead"]);
  });

  it("detects bot-protection challenge pages", () => {
    expect(looksBlocked("<title>Just a moment...</title>", 403)).toBe(true);
    expect(looksBlocked("<html>normal jobs page</html>", 200)).toBe(false);
  });

  it("extracts vacancy anchors generically", () => {
    const html = `<a href="/jobs/555123/" title="Senior PHP Developer">Senior PHP</a><a href="/jobs/555123/">dup</a>`;
    expect(parseAnchorJobs(html, "https://www.work.ua", /\/jobs\/(\d+)\//)).toEqual([
      {
        id: "555123",
        title: "Senior PHP Developer",
        url: "https://www.work.ua/jobs/555123/",
      },
    ]);
  });

  it("reports a blocked source as an error instead of throwing", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => ({
        ok: false,
        status: 403,
        text: async () => "<title>Just a moment...</title>",
      })),
    );
    const result = await workUaProvider.search([{ keywords: "PHP" }]);
    expect(result.jobs).toEqual([]);
    expect(result.errors[0].reason).toMatch(/bot protection/);
  });
});
