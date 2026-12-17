import type { JobDetails } from "../types";
import type { PortalProvider, PortalQuery, PortalSearchResult } from "./types";
import { applyPortalQuery } from "./filter";
import { htmlToText } from "./html";

// Himalayas' public jobs feed: GET /jobs/api returns the latest remote
// openings as JSON; the search parameter does not narrow it server-side, so
// filtering happens locally.
export const HIMALAYAS_API_URL =
  process.env.HIMALAYAS_API_URL || "https://himalayas.app/jobs/api";

export interface HimalayasJob {
  title?: string;
  companyName?: string;
  description?: string;
  excerpt?: string;
  applicationLink?: string;
  guid?: string;
  pubDate?: string | number;
  locationRestrictions?: string[];
  employmentType?: string;
  minSalary?: number;
  maxSalary?: number;
  currency?: string;
}

export function parseHimalayas(payload: unknown): JobDetails[] {
  const list = Array.isArray((payload as any)?.jobs)
    ? (payload as any).jobs
    : [];
  const jobs: JobDetails[] = [];

  for (const entry of list as HimalayasJob[]) {
    const url = entry.applicationLink || entry.guid;
    if (!entry?.title || !url) continue;
    const salary =
      entry.minSalary || entry.maxSalary
        ? `${entry.currency ?? ""} ${entry.minSalary ?? "?"}–${entry.maxSalary ?? "?"}`.trim()
        : undefined;
    jobs.push({
      title: entry.title,
      company: entry.companyName ?? "",
      location: (entry.locationRestrictions ?? []).join(", "),
      description: entry.description
        ? htmlToText(entry.description)
        : (entry.excerpt ?? ""),
      url,
      // The feed sends unix seconds as a number (older payloads: ISO string).
      postedDate:
        typeof entry.pubDate === "number"
          ? new Date(entry.pubDate * 1000).toISOString()
          : entry.pubDate,
      salary,
      employmentType: entry.employmentType,
      isRemote: true,
      workplaceType: "remote",
    });
  }
  return jobs;
}

export async function searchHimalayasJobs(
  queries: PortalQuery[],
  options: { signal?: AbortSignal; apiUrl?: string; maxPages?: number } = {},
): Promise<PortalSearchResult> {
  const jobs: JobDetails[] = [];
  const errors: { token: string; reason: string }[] = [];

  // The feed ignores the search term and returns the latest page, so walk a
  // few cursor pages and filter locally (same approach as the other feeds).
  let all: JobDetails[] | null = null;
  let fetchError: string | null = null;
  try {
    const collected: JobDetails[] = [];
    let cursor: string | null = null;
    const maxPages = options.maxPages ?? 5;
    for (let page = 0; page < maxPages; page++) {
      const url = new URL(options.apiUrl || HIMALAYAS_API_URL);
      if (cursor) url.searchParams.set("cursor", cursor);
      const response = await fetch(url, {
        headers: { Accept: "application/json" },
        signal: options.signal ?? AbortSignal.timeout(30000),
      });
      if (!response.ok) {
        throw new Error(`Himalayas API failed: HTTP ${response.status}`);
      }
      const payload = await response.json();
      const pageJobs = parseHimalayas(payload);
      collected.push(...pageJobs);
      cursor = payload?.nextCursor ?? null;
      if (!cursor || pageJobs.length === 0) break;
    }
    all = collected;
  } catch (error) {
    fetchError = error instanceof Error ? error.message : String(error);
  }

  for (const query of queries) {
    if (!all) {
      errors.push({
        token: query.keywords || "(all)",
        reason: fetchError ?? "Himalayas API unavailable",
      });
      continue;
    }
    jobs.push(...applyPortalQuery(all, query));
  }

  return { jobs, errors };
}

export const himalayasProvider: PortalProvider = {
  id: "himalayas",
  label: "Himalayas",
  search: (queries) => searchHimalayasJobs(queries),
};
