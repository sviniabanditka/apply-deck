import type { JobDetails } from "../types";
import type { PortalProvider, PortalQuery, PortalSearchResult } from "./types";
import { applyPortalQuery } from "./filter";
import { htmlToText } from "./html";

// WorkingNomads' public JSON feed behind their listing page.
export const WORKINGNOMADS_API_URL =
  process.env.WORKINGNOMADS_API_URL ||
  "https://www.workingnomads.com/api/exposed_jobs/";

export interface WorkingNomadsJob {
  url?: string;
  title?: string;
  company_name?: string;
  category_name?: string;
  location?: string;
  pub_date?: string;
  description?: string;
  tags?: string;
}

export function parseWorkingNomads(payload: unknown): JobDetails[] {
  const list = Array.isArray(payload) ? payload : [];
  const jobs: JobDetails[] = [];

  for (const entry of list as WorkingNomadsJob[]) {
    if (!entry?.title || !entry?.url) continue;
    jobs.push({
      title: entry.title,
      company: entry.company_name ?? "",
      location: entry.location ?? "",
      description: entry.description ? htmlToText(entry.description) : "",
      url: entry.url,
      postedDate: entry.pub_date,
      employmentType: entry.category_name,
      isRemote: true,
      workplaceType: "remote",
    });
  }
  return jobs;
}

export async function searchWorkingNomadsJobs(
  queries: PortalQuery[],
  options: { signal?: AbortSignal; apiUrl?: string } = {},
): Promise<PortalSearchResult> {
  const jobs: JobDetails[] = [];
  const errors: { token: string; reason: string }[] = [];

  let all: JobDetails[] | null = null;
  let fetchError: string | null = null;
  try {
    const response = await fetch(options.apiUrl || WORKINGNOMADS_API_URL, {
      headers: { Accept: "application/json" },
      signal: options.signal ?? AbortSignal.timeout(30000),
    });
    if (!response.ok) {
      fetchError = `WorkingNomads API failed: HTTP ${response.status}`;
    } else {
      all = parseWorkingNomads(await response.json());
    }
  } catch (error) {
    fetchError = error instanceof Error ? error.message : String(error);
  }

  for (const query of queries) {
    if (!all) {
      errors.push({
        token: query.keywords || "(all)",
        reason: fetchError ?? "WorkingNomads API unavailable",
      });
      continue;
    }
    jobs.push(...applyPortalQuery(all, query));
  }

  return { jobs, errors };
}

export const workingNomadsProvider: PortalProvider = {
  id: "workingnomads",
  label: "Working Nomads",
  search: (queries) => searchWorkingNomadsJobs(queries),
};
