import { parseRemoteOk } from "@/lib/scraper/portals/remoteok";
import { parseArbeitnow } from "@/lib/scraper/portals/arbeitnow";
import { parseHimalayas } from "@/lib/scraper/portals/himalayas";
import { parseWwrRss } from "@/lib/scraper/portals/weworkremotely";
import { matchesPortalQuery } from "@/lib/scraper/portals/filter";

describe("global portal parsers", () => {
  it("parses RemoteOK payloads and skips the legal notice entry", () => {
    const jobs = parseRemoteOk([
      { legal: "terms" },
      {
        id: 123,
        company: "Chaos",
        position: "Senior PHP Engineer",
        location: "Worldwide",
        tags: ["php", "laravel"],
        date: "2026-12-10T12:00:00+00:00",
        url: "https://remoteok.com/remote-jobs/x",
        description: "<p>Build <b>APIs</b></p>",
        salary_min: 60000,
        salary_max: 90000,
      },
    ]);
    expect(jobs).toHaveLength(1);
    expect(jobs[0]).toMatchObject({
      title: "Senior PHP Engineer",
      company: "Chaos",
      workplaceType: "remote",
      salary: "$60000–$90000",
    });
    expect(jobs[0].description).toContain("Build APIs");
  });

  it("parses Arbeitnow payloads", () => {
    const jobs = parseArbeitnow({
      data: [
        {
          slug: "php-dev-berlin-1",
          company_name: "Acme",
          title: "PHP Developer (m/w/d)",
          description: "<p>Berlin team</p>",
          url: "https://www.arbeitnow.com/jobs/companies/acme/php-1",
          created_at: "1796500000",
          job_types: ["full-time"],
          location: "Berlin",
          remote: false,
        },
      ],
    });
    expect(jobs).toHaveLength(1);
    expect(jobs[0]).toMatchObject({
      title: "PHP Developer (m/w/d)",
      company: "Acme",
      location: "Berlin",
      employmentType: "full-time",
    });
    expect(jobs[0].postedDate).toMatch(/^20\d\d-/);
  });

  it("parses Himalayas payloads", () => {
    const jobs = parseHimalayas({
      jobs: [
        {
          title: "Backend Engineer",
          companyName: "Globex",
          description: "<h3>About</h3><p>Remote team</p>",
          applicationLink: "https://himalayas.app/companies/globex/jobs/be-1",
          pubDate: "2026-12-09T00:00:00.000Z",
          locationRestrictions: ["Worldwide"],
          employmentType: "Full Time",
          minSalary: 80000,
          maxSalary: 120000,
          currency: "USD",
        },
      ],
    });
    expect(jobs).toHaveLength(1);
    expect(jobs[0]).toMatchObject({
      company: "Globex",
      location: "Worldwide",
      workplaceType: "remote",
      salary: "USD 80000–120000",
    });
    expect(jobs[0].description).toContain("Remote team");
  });

  it("parses We Work Remotely RSS items", () => {
    const xml = `<rss><channel><item>
      <title>Elvoro: AI Creative Engineer</title>
      <link>https://weworkremotely.com/remote-jobs/elvoro-ai-creative-engineer</link>
      <region>Anywhere in the World</region>
      <pubDate>Wed, 09 Dec 2026 10:00:00 +0000</pubDate>
      <description>&lt;p&gt;About &amp;amp; Mission&lt;/p&gt;&lt;p&gt;Build agents&lt;/p&gt;</description>
    </item></channel></rss>`;

    const jobs = parseWwrRss(xml);
    expect(jobs).toHaveLength(1);
    expect(jobs[0]).toMatchObject({
      company: "Elvoro",
      title: "AI Creative Engineer",
      location: "Anywhere in the World",
      workplaceType: "remote",
    });
    expect(jobs[0].description).toContain("Build agents");
    expect(jobs[0].postedDate).toMatch(/^2026-12-09/);
  });

  it("filters locally by keywords, workplace and age", () => {
    const job = {
      title: "PHP Developer",
      company: "Acme",
      location: "Berlin",
      description: "Laravel APIs",
      url: "https://example.com/1",
      postedDate: "2026-12-10T00:00:00.000Z",
      workplaceType: "remote" as const,
    };
    const now = new Date("2026-12-11T00:00:00.000Z");

    expect(matchesPortalQuery(job, { keywords: "php" }, now)).toBe(true);
    expect(matchesPortalQuery(job, { keywords: "golang" }, now)).toBe(false);
    expect(
      matchesPortalQuery(job, { keywords: "", remote: "onsite" }, now),
    ).toBe(false);
    expect(
      matchesPortalQuery(job, { keywords: "", jobageDays: 30 }, now),
    ).toBe(true);
    expect(
      matchesPortalQuery(job, { keywords: "", jobageDays: 0 + 1 }, new Date("2027-06-01T00:00:00.000Z")),
    ).toBe(false);
  });
});
