// LinkedIn's public guest endpoints (no auth). Ported from the original CLI
// linkedin-search CLI: the search page is HTML cards, the posting page is a
// detail HTML we parse for the description.
import pLimit from "p-limit";
import type { JobDetails } from "../types";
import type { PortalProvider, PortalQuery, PortalSearchResult } from "./types";

export const LINKEDIN_SEARCH_URL =
  "https://www.linkedin.com/jobs-guest/jobs/api/seeMoreJobPostings/search";
export const LINKEDIN_DETAIL_URL =
  "https://www.linkedin.com/jobs-guest/jobs/api/jobPosting";

const UA = "Mozilla/5.0 (compatible; job-search-system/1.0)";

export interface LinkedInJobCard {
  id: string;
  title: string;
  company: string | null;
  location: string | null;
  date: string | null;
  url: string;
}

export interface LinkedInJobDetail extends LinkedInJobCard {
  description: string | null;
}

export function buildLinkedInSearchUrl(
  query: PortalQuery,
  page = 1,
): string {
  const params = new URLSearchParams();
  if (query.keywords) params.set("keywords", query.keywords);
  if (query.location) params.set("location", query.location);
  if (query.jobageDays && query.jobageDays > 0 && query.jobageDays < 9999) {
    params.set("f_TPR", `r${query.jobageDays * 86400}`);
  }
  if (query.remote) {
    params.set(
      "f_WT",
      query.remote === "remote" ? "2" : query.remote === "hybrid" ? "3" : "1",
    );
  }
  params.set("start", String((page - 1) * 10));
  return `${LINKEDIN_SEARCH_URL}?${params.toString()}`;
}

const decodeEntities = (text: string): string =>
  text
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&apos;/g, "'")
    .replace(/&nbsp;/g, " ");

const stripTags = (html: string): string =>
  html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();

const clean = (html: string): string => decodeEntities(stripTags(html));

// Splits on the posting URN so one malformed card cannot break the rest.
export function parseLinkedInJobCards(html: string): LinkedInJobCard[] {
  const results: LinkedInJobCard[] = [];
  const chunks = html
    .split(/data-entity-urn="urn:li:jobPosting:/)
    .slice(1);

  for (const chunk of chunks) {
    const idMatch = chunk.match(/^(\d+)/);
    if (!idMatch) continue;
    const id = idMatch[1];

    const linkMatch = chunk.match(
      /class="base-card__full-link[^"]*"[^>]*href="([^"]+)"/i,
    );
    const url = linkMatch
      ? decodeEntities(linkMatch[1]).split("?")[0]
      : `https://www.linkedin.com/jobs/view/${id}`;

    let title: string | null = null;
    const h3 = chunk.match(
      /class="base-search-card__title"[^>]*>([\s\S]*?)<\/h3>/i,
    );
    if (h3) title = clean(h3[1]);
    if (!title) {
      const sr = chunk.match(/class="sr-only"[^>]*>([\s\S]*?)<\/span>/i);
      if (sr) title = clean(sr[1]);
    }
    if (!title) continue;

    const sub = chunk.match(
      /class="base-search-card__subtitle"[^>]*>([\s\S]*?)<\/h4>/i,
    );
    const company = sub ? clean(sub[1]) || null : null;

    const loc = chunk.match(
      /class="job-search-card__location"[^>]*>([\s\S]*?)<\/span>/i,
    );
    const location = loc ? clean(loc[1]) || null : null;

    const dt = chunk.match(
      /class="job-search-card__listdate[^"]*"[^>]*datetime="([^"]+)"/i,
    );

    results.push({ id, title, company, location, date: dt ? dt[1] : null, url });
  }
  return results;
}

export function parseLinkedInJobDetail(
  html: string,
  card: LinkedInJobCard,
): LinkedInJobDetail {
  const orgMatch = html.match(
    /class="topcard__org-name-link[^"]*"[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/i,
  );
  const company = orgMatch ? clean(orgMatch[2]) || card.company : card.company;

  const locMatch = html.match(
    /class="topcard__flavor topcard__flavor--bullet"[^>]*>([\s\S]*?)<\/span>/i,
  );
  const location = locMatch ? clean(locMatch[1]) || card.location : card.location;

  const descMatch = html.match(
    /class="(?:show-more-less-html__markup|description__text)[^"]*"[^>]*>([\s\S]*?)<\/(?:div|section)>/i,
  );
  const description = descMatch
    ? decodeEntities(
        descMatch[1]
          .replace(/<\s*br\s*\/?>/gi, "\n")
          .replace(/<\/(p|li|ul|ol|div|h\d)>/gi, "\n")
          .replace(/<[^>]+>/g, " "),
      )
        .replace(/[ \t]+/g, " ")
        .replace(/ *\n */g, "\n")
        .replace(/\n{3,}/g, "\n\n")
        .trim() || null
    : null;

  return { ...card, company, location, description };
}

export function mapLinkedInJob(
  detail: LinkedInJobDetail,
  workplace?: PortalQuery["remote"],
): JobDetails {
  return {
    title: detail.title,
    company: detail.company ?? "",
    location: detail.location ?? "",
    description: detail.description ?? "",
    url: detail.url,
    postedDate: detail.date ?? undefined,
    isRemote: workplace === "remote",
    workplaceType: workplace,
  };
}

async function htmlFetch(url: string, signal?: AbortSignal): Promise<string> {
  const maxRetries = 4;
  let delay = 500;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    const response = await fetch(url, {
      headers: {
        "User-Agent": UA,
        Accept:
          "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
        "Accept-Language": "en-US,en;q=0.9",
        "X-Requested-With": "XMLHttpRequest",
      },
      redirect: "follow",
      signal: signal ?? AbortSignal.timeout(15000),
    });
    if (response.status === 429 || response.status >= 500) {
      if (attempt === maxRetries) {
        throw new Error(`Request failed: ${response.status}`);
      }
      await new Promise((resolve) => setTimeout(resolve, delay));
      delay = Math.min(delay * 2, 8000);
      continue;
    }
    if (response.status === 404) return "";
    if (!response.ok) throw new Error(`Request failed: ${response.status}`);
    return response.text();
  }
  throw new Error("Request failed after max retries");
}

export async function searchLinkedInJobs(
  queries: PortalQuery[],
  options: { signal?: AbortSignal; detailConcurrency?: number } = {},
): Promise<PortalSearchResult> {
  const jobs: JobDetails[] = [];
  const errors: { token: string; reason: string }[] = [];
  const limit = pLimit(options.detailConcurrency ?? 3);

  for (const query of queries) {
    try {
      const html = await htmlFetch(buildLinkedInSearchUrl(query), options.signal);
      let cards = parseLinkedInJobCards(html);
      if (query.limit !== undefined && query.limit >= 0) {
        cards = cards.slice(0, query.limit);
      }

      const details = await Promise.all(
        cards.map((card) =>
          limit(async () => {
            if (options.signal?.aborted) return null;
            try {
              const detailHtml = await htmlFetch(
                `${LINKEDIN_DETAIL_URL}/${card.id}`,
                options.signal,
              );
              return parseLinkedInJobDetail(detailHtml, card);
            } catch {
              // A card with no description is still a usable posting.
              return { ...card, description: null };
            }
          }),
        ),
      );

      for (const detail of details) {
        if (detail) jobs.push(mapLinkedInJob(detail, query.remote));
      }
    } catch (error) {
      errors.push({
        token: query.keywords || "(all)",
        reason: error instanceof Error ? error.message : String(error),
      });
    }
  }

  return { jobs, errors };
}

export const linkedInProvider: PortalProvider = {
  id: "linkedin",
  label: "LinkedIn",
  search: (queries) => searchLinkedInJobs(queries),
};
