import type { JobDetails } from "../types";
import type { PortalProvider, PortalQuery, PortalSearchResult } from "./types";
import { htmlToText } from "./html";

// Jobico publishes one full XML feed of every opening (no search parameters),
// so the provider downloads it once per query and filters locally.
export const JOBICO_FEED_URL =
  process.env.JOBICO_FEED_URL || "https://jobico.io/api/feeds/jobs.xml";

const xmlUnescape = (text: string): string =>
  text
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&apos;/g, "'");

const field = (block: string, name: string): string => {
  const match = block.match(new RegExp(`<${name}>([\\s\\S]*?)</${name}>`));
  return match ? match[1].trim() : "";
};

export interface JobicoJob extends JobDetails {}

export function parseJobicoFeed(xml: string): JobicoJob[] {
  const jobs: JobicoJob[] = [];
  const blocks = xml.match(/<job>[\s\S]*?<\/job>/g) ?? [];

  for (const block of blocks) {
    const title = xmlUnescape(field(block, "title"));
    const url = xmlUnescape(field(block, "link"));
    if (!title || !url) continue;

    const locationType = xmlUnescape(field(block, "locationtype"));
    const isWorkMode = ["remote", "hybrid", "onsite"].includes(
      locationType.toLowerCase(),
    );
    const descriptionHtml = field(block, "description")
      .replace(/<!\[CDATA\[|\]\]>/g, "");

    jobs.push({
      title,
      company: xmlUnescape(field(block, "company")),
      location: isWorkMode ? "" : locationType,
      description: htmlToText(descriptionHtml),
      url,
      postedDate: field(block, "date") || undefined,
      employmentType: field(block, "employmenttype") || undefined,
      isRemote: locationType.toLowerCase() === "remote",
      workplaceType: isWorkMode ? locationType.toLowerCase() : undefined,
    });
  }
  return jobs;
}

export function filterJobicoJobs(
  jobs: JobicoJob[],
  query: PortalQuery,
  now: Date = new Date(),
): JobicoJob[] {
  const tokens = query.keywords
    .toLowerCase()
    .split(/\s+/)
    .filter((token) => token.length > 1);

  return jobs.filter((job) => {
    const haystack =
      `${job.title} ${job.company} ${job.description}`.toLowerCase();
    if (tokens.length > 0 && !tokens.some((token) => haystack.includes(token))) {
      return false;
    }
    if (query.location) {
      const wanted = query.location.toLowerCase();
      const where = `${job.location} ${job.workplaceType ?? ""}`.toLowerCase();
      if (!where.includes(wanted)) return false;
    }
    if (query.remote && job.workplaceType !== query.remote) return false;
    if (query.jobageDays && job.postedDate) {
      const posted = new Date(job.postedDate).getTime();
      const cutoff = now.getTime() - query.jobageDays * 24 * 60 * 60 * 1000;
      if (!Number.isNaN(posted) && posted < cutoff) return false;
    }
    return true;
  });
}

export async function searchJobicoJobs(
  queries: PortalQuery[],
  options: { signal?: AbortSignal; feedUrl?: string } = {},
): Promise<PortalSearchResult> {
  const jobs: JobDetails[] = [];
  const errors: { token: string; reason: string }[] = [];

  let all: JobicoJob[] | null = null;
  let feedError: string | null = null;
  try {
    const response = await fetch(options.feedUrl || JOBICO_FEED_URL, {
      headers: { Accept: "application/xml,text/xml,*/*" },
      redirect: "follow",
      signal: options.signal ?? AbortSignal.timeout(30000),
    });
    if (!response.ok) {
      feedError = `Jobico feed failed: HTTP ${response.status}`;
    } else {
      all = parseJobicoFeed(await response.text());
    }
  } catch (error) {
    feedError = error instanceof Error ? error.message : String(error);
  }

  for (const query of queries) {
    if (!all) {
      errors.push({
        token: query.keywords || "(all)",
        reason: feedError ?? "Jobico feed unavailable",
      });
      continue;
    }
    let filtered = filterJobicoJobs(all, query);
    if (query.limit !== undefined && query.limit >= 0) {
      filtered = filtered.slice(0, query.limit);
    }
    jobs.push(...filtered);
  }

  return { jobs, errors };
}

export const jobicoProvider: PortalProvider = {
  id: "jobico",
  label: "Jobico",
  search: (queries) => searchJobicoJobs(queries),
};
