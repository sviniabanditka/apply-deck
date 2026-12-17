import {
  buildFreehireSearchUrl,
  mapFreehireJob,
  searchFreehireJobs,
} from "@/lib/scraper/portals/freehire";
import {
  buildLinkedInSearchUrl,
  mapLinkedInJob,
  parseLinkedInJobCards,
  parseLinkedInJobDetail,
  searchLinkedInJobs,
} from "@/lib/scraper/portals/linkedin";
import { parsePortalConfig } from "@/lib/scraper/automation-run/config";

const linkedInCard = `
<li>
  <div class="base-card" data-entity-urn="urn:li:jobPosting:3901234567">
    <a class="base-card__full-link" href="https://www.linkedin.com/jobs/view/3901234567?refId=abc">
      <span class="sr-only">Senior PHP Engineer</span>
    </a>
    <h3 class="base-search-card__title">Senior PHP Engineer</h3>
    <h4 class="base-search-card__subtitle"><a href="/company/acme">Acme</a></h4>
    <span class="job-search-card__location">Kyiv, Ukraine</span>
    <time class="job-search-card__listdate" datetime="2026-12-01">2026-12-01</time>
  </div>
</li>`;

const linkedInDetail = `
<div class="topcard">
  <a class="topcard__org-name-link" href="/company/acme">Acme</a>
  <span class="topcard__flavor topcard__flavor--bullet">Kyiv, Ukraine</span>
  <div class="show-more-less-html__markup">
    <p>We build things.</p>
    <p>PHP &amp; Laravel required.</p>
  </div>
</div>`;

const freehireJob = {
  public_slug: "senior-php-acme",
  url: "https://freehire.me/jobs/senior-php-acme",
  title: "Senior PHP Engineer",
  company: "Acme",
  location: "Remote",
  description: "Great role",
  work_mode: "remote",
  posted_at: "2026-12-01T10:00:00Z",
  enrichment: { employment_type: "full_time", salary_min: 3000, salary_max: 4000, salary_currency: "USD" },
};

describe("portal sources", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  describe("linkedin", () => {
    it("builds the guest search URL from a query", () => {
      const url = new URL(
        buildLinkedInSearchUrl({
          keywords: "PHP Laravel",
          location: "Ukraine",
          remote: "remote",
          jobageDays: 7,
        }),
      );
      expect(url.origin + url.pathname).toBe(
        "https://www.linkedin.com/jobs-guest/jobs/api/seeMoreJobPostings/search",
      );
      expect(url.searchParams.get("keywords")).toBe("PHP Laravel");
      expect(url.searchParams.get("location")).toBe("Ukraine");
      expect(url.searchParams.get("f_WT")).toBe("2");
      expect(url.searchParams.get("f_TPR")).toBe("r604800");
      expect(url.searchParams.get("start")).toBe("0");
    });

    it("parses cards and details into JobDetails", () => {
      const cards = parseLinkedInJobCards(linkedInCard);
      expect(cards).toHaveLength(1);
      expect(cards[0]).toMatchObject({
        id: "3901234567",
        title: "Senior PHP Engineer",
        company: "Acme",
        location: "Kyiv, Ukraine",
        url: "https://www.linkedin.com/jobs/view/3901234567",
      });

      const detail = parseLinkedInJobDetail(linkedInDetail, cards[0]);
      expect(detail.description).toContain("We build things.");
      expect(detail.description).toContain("PHP & Laravel required.");

      const job = mapLinkedInJob(detail, "remote");
      expect(job).toMatchObject({
        title: "Senior PHP Engineer",
        company: "Acme",
        location: "Kyiv, Ukraine",
        isRemote: true,
        workplaceType: "remote",
      });
    });

    it("searches and hydrates each card with one detail fetch", async () => {
      const fetchMock = vi.fn(async (url: string) => ({
        ok: true,
        status: 200,
        text: async () =>
          url.includes("jobPosting") ? linkedInDetail : linkedInCard,
      }));
      vi.stubGlobal("fetch", fetchMock);

      const result = await searchLinkedInJobs([
        { keywords: "PHP", limit: 5 },
      ]);

      expect(result.errors).toEqual([]);
      expect(result.jobs).toHaveLength(1);
      expect(result.jobs[0].description).toContain("Laravel");
      // One search page + one detail per card.
      expect(fetchMock).toHaveBeenCalledTimes(2);
    });

    it("records a query failure instead of throwing", async () => {
      vi.stubGlobal(
        "fetch",
        vi.fn(async () => ({ ok: false, status: 403, text: async () => "" })),
      );
      const result = await searchLinkedInJobs([{ keywords: "PHP" }]);
      expect(result.jobs).toEqual([]);
      expect(result.errors[0].token).toBe("PHP");
    });
  });

  describe("freehire", () => {
    it("builds the search URL with facets", () => {
      const url = new URL(
        buildFreehireSearchUrl(
          { keywords: "Go", remote: "remote", jobageDays: 14, limit: 5 },
          "https://freehire.example",
        ),
      );
      expect(url.origin).toBe("https://freehire.example");
      expect(url.pathname).toBe("/api/v1/agent/jobs/search");
      expect(url.searchParams.get("q")).toBe("Go");
      expect(url.searchParams.get("work_mode")).toBe("remote");
      expect(url.searchParams.get("posted_within_days")).toBe("14");
      expect(url.searchParams.get("include_description")).toBe("true");
    });

    it("maps a freehire job to JobDetails", () => {
      expect(mapFreehireJob(freehireJob)).toMatchObject({
        title: "Senior PHP Engineer",
        company: "Acme",
        location: "Remote",
        employmentType: "full_time",
        isRemote: true,
        salary: "USD 3000–4000",
      });
    });

    it("searches the API and maps the envelope", async () => {
      vi.stubGlobal(
        "fetch",
        vi.fn(async () => ({
          ok: true,
          json: async () => ({ data: [freehireJob], meta: { total: 1 } }),
        })),
      );
      const result = await searchFreehireJobs([{ keywords: "PHP" }]);
      expect(result.errors).toEqual([]);
      expect(result.jobs[0].url).toBe(freehireJob.url);
    });
  });

  describe("portal config", () => {
    it("parses a stored portal source config", () => {
      const config = parsePortalConfig(
        JSON.stringify({
          linkedin: { queries: [{ keywords: "PHP" }], topK: 4 },
        }),
        "linkedin",
      );
      expect(config).toMatchObject({
        queries: [{ keywords: "PHP" }],
        topK: 4,
        saveUnanalyzed: true,
      });
    });

    it("returns null when there are no queries", () => {
      expect(parsePortalConfig("{}", "linkedin")).toBeNull();
      expect(
        parsePortalConfig(JSON.stringify({ linkedin: { queries: [] } }), "linkedin"),
      ).toBeNull();
    });
  });
});
