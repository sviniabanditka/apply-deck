import type { JobDetails } from "../types";
import type { PortalProvider, PortalQuery, PortalSearchResult } from "./types";
import { applyPortalQuery } from "./filter";
import { htmlToText } from "./html";

// Arbeitnow's public job-board API: page 1 holds the most recent ~300 EU/
// remote openings. The search param is ignored upstream, so we filter
// locally like the other feed-based sources.
export const ARBEITNOW_API_URL =
  process.env.ARBEITNOW_API_URL ||
  "https://www.arbeitnow.com/api/job-board-api?page=1";

export interface ArbeitnowJob {
  slug?: string;
  company_name?: string;
  title?: string;
  description?: string;
  url?: string;
  created_at?: string | number;
  job_types?: string[];
  location?: string;
  tags?: string[];
  remote?: boolean;
}

export function parseArbeitnow(payload: unknown): JobDetails[] {
  const list = Array.isArray((payload as any)?.data)
    ? (payload as any).data
    : [];
  const jobs: JobDetails[] = [];

  for (const entry of list as ArbeitnowJob[]) {
    if (!entry?.title || !entry?.url) continue;
    const posted = entry.created_at
      ? new Date(Number(entry.created_at) * 1000).toISOString()
      : undefined;
    jobs.push({
      title: entry.title,
      company: entry.company_name ?? "",
      location: entry.remote ? "Remote" : (entry.location ?? ""),
      description: entry.description ? htmlToText(entry.description) : "",
      url: entry.url,
      postedDate: posted,
      employmentType: entry.job_types?.join(", "),
      isRemote: Boolean(entry.remote),
      workplaceType: entry.remote ? "remote" : undefined,
    });
  }
  return jobs;
}

export async function searchArbeitnowJobs(
  queries: PortalQuery[],
  options: { signal?: AbortSignal; apiUrl?: string } = {},
): Promise<PortalSearchResult> {
  const jobs: JobDetails[] = [];
  const errors: { token: string; reason: string }[] = [];

  let all: JobDetails[] | null = null;
  let fetchError: string | null = null;
  try {
    const response = await fetch(options.apiUrl || ARBEITNOW_API_URL, {
      headers: { Accept: "application/json" },
      signal: options.signal ?? AbortSignal.timeout(30000),
    });
    if (!response.ok) {
      fetchError = `Arbeitnow API failed: HTTP ${response.status}`;
    } else {
      all = parseArbeitnow(await response.json());
    }
  } catch (error) {
    fetchError = error instanceof Error ? error.message : String(error);
  }

  for (const query of queries) {
    if (!all) {
      errors.push({
        token: query.keywords || "(all)",
        reason: fetchError ?? "Arbeitnow API unavailable",
      });
      continue;
    }
    jobs.push(...applyPortalQuery(all, query));
  }

  return { jobs, errors };
}

export const arbeitnowProvider: PortalProvider = {
  id: "arbeitnow",
  label: "Arbeitnow",
  search: (queries) => searchArbeitnowJobs(queries),
};
