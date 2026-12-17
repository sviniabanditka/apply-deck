import { parseWorkingNomads } from "@/lib/scraper/portals/workingnomads";
import { parseRelocateCards, relocateSlug } from "@/lib/scraper/portals/relocate";

const relocateHtml = `
<ul>
<li class="job-slot">
  <div class="job-card">
    <div class="job-card__info">
      <p class="job-card__fact"><svg></svg> Netherlands </p>
      <p class="job-card__fact"><svg></svg> Picnic </p>
    </div>
    <div class="job-card__title">
      <a href="/netherlands/amsterdam/picnic/staff-ai-engineer-10305" class="block">
        <b>Staff AI Engineer</b> in Amsterdam
      </a>
    </div>
    <p class="job-card__preview">Build the intelligence that helps households…</p>
  </div>
</li>
</ul>`;

describe("more portal parsers", () => {
  it("parses Working Nomads JSON entries", () => {
    const jobs = parseWorkingNomads([
      {
        url: "https://www.workingnomads.com/job/go/1/",
        title: "Senior Vue Developer",
        company_name: "Lemon.io",
        location: "Europe",
        pub_date: "2026-12-10T08:12:10-05:00",
        category_name: "Development",
        tags: "vuejs,typescript",
        description: "<p>Build <b>apps</b></p>",
      },
      { title: "missing url" },
    ]);

    expect(jobs).toHaveLength(1);
    expect(jobs[0]).toMatchObject({
      title: "Senior Vue Developer",
      company: "Lemon.io",
      location: "Europe",
      workplaceType: "remote",
    });
    expect(jobs[0].description).toContain("Build apps");
    expect(jobs[0].postedDate).toBe("2026-12-10T08:12:10-05:00");
  });

  it("slugifies the first keyword for Relocate.me", () => {
    expect(relocateSlug("PHP Laravel")).toBe("php");
    expect(relocateSlug("")).toBe("");
  });

  it("parses Relocate.me job cards", () => {
    const cards = parseRelocateCards(relocateHtml);
    expect(cards).toHaveLength(1);
    expect(cards[0]).toMatchObject({
      title: "Staff AI Engineer",
      company: "Picnic",
      location: "Netherlands",
      url: "https://relocate.me/netherlands/amsterdam/picnic/staff-ai-engineer-10305",
    });
    expect(cards[0].snippet).toContain("households");
  });
});
