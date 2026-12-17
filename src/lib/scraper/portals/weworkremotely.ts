import type { JobDetails } from "../types";
import type { PortalProvider, PortalQuery, PortalSearchResult } from "./types";
import { applyPortalQuery } from "./filter";
import { htmlToText } from "./html";

// We Work Remotely's programming-category RSS feed. Item titles are
// "Company: Position"; the description carries the full posting (often with
// a Headquarters line we strip from the description text).
export const WWR_FEED_URL =
  process.env.WWR_FEED_URL ||
  "https://weworkremotely.com/categories/remote-programming-jobs.rss";

const xmlUnescape = (text: string): string =>
  text
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, "&");

const field = (block: string, name: string): string => {
  const match = block.match(new RegExp(`<${name}>([\\s\\S]*?)</${name}>`));
  return match ? match[1].trim() : "";
};

export function parseWwrRss(xml: string): JobDetails[] {
  const jobs: JobDetails[] = [];
  const blocks = xml.match(/<item>[\s\S]*?<\/item>/g) ?? [];

  for (const block of blocks) {
    const rawTitle = xmlUnescape(field(block, "title"));
    const url = xmlUnescape(field(block, "link"));
    if (!rawTitle || !url) continue;

    const separator = rawTitle.indexOf(": ");
    const company =
      separator > 0 ? rawTitle.slice(0, separator).trim() : "";
    const title =
      separator > 0 ? rawTitle.slice(separator + 2).trim() : rawTitle;

    const description = htmlToText(xmlUnescape(field(block, "description")));

    jobs.push({
      title,
      company,
      location: xmlUnescape(field(block, "region")),
      description,
      url,
      postedDate: field(block, "pubDate")
        ? new Date(field(block, "pubDate")).toISOString()
        : undefined,
      isRemote: true,
      workplaceType: "remote",
    });
  }
  return jobs;
}

export async function searchWwrJobs(
  queries: PortalQuery[],
  options: { signal?: AbortSignal; feedUrl?: string } = {},
): Promise<PortalSearchResult> {
  const jobs: JobDetails[] = [];
  const errors: { token: string; reason: string }[] = [];

  let all: JobDetails[] | null = null;
  let fetchError: string | null = null;
  try {
    const response = await fetch(options.feedUrl || WWR_FEED_URL, {
      headers: { Accept: "application/rss+xml,text/xml,*/*" },
      signal: options.signal ?? AbortSignal.timeout(30000),
    });
    if (!response.ok) {
      fetchError = `We Work Remotely feed failed: HTTP ${response.status}`;
    } else {
      all = parseWwrRss(await response.text());
    }
  } catch (error) {
    fetchError = error instanceof Error ? error.message : String(error);
  }

  for (const query of queries) {
    if (!all) {
      errors.push({
        token: query.keywords || "(all)",
        reason: fetchError ?? "We Work Remotely feed unavailable",
      });
      continue;
    }
    jobs.push(...applyPortalQuery(all, query));
  }

  return { jobs, errors };
}

export const wwrProvider: PortalProvider = {
  id: "wwr",
  label: "We Work Remotely",
  search: (queries) => searchWwrJobs(queries),
};
