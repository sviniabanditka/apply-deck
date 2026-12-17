import type { JobDetails } from "../types";
import type { PortalProvider, PortalQuery, PortalSearchResult } from "./types";
import { applyPortalQuery } from "./filter";
import { htmlToText } from "./html";

// RemoteOK's public API: GET /api returns recent remote jobs (first entry is
// a legal/terms notice object without an id). Terms ask for a followed link
// back to the posting URL, which every saved job keeps.
export const REMOTEOK_API_URL =
  process.env.REMOTEOK_API_URL || "https://remoteok.com/api";

export interface RemoteOkJob {
  id?: string | number;
  company?: string;
  position?: string;
  location?: string;
  tags?: string[];
  date?: string;
  url?: string;
  description?: string;
  salary_min?: number;
  salary_max?: number;
}

export function parseRemoteOk(payload: unknown): JobDetails[] {
  const list = Array.isArray(payload) ? payload : [];
  const jobs: JobDetails[] = [];

  for (const entry of list as RemoteOkJob[]) {
    if (!entry?.id || !entry.position || !entry.url) continue;
    const salary =
      entry.salary_min || entry.salary_max
        ? `$${entry.salary_min ?? "?"}–$${entry.salary_max ?? "?"}`
        : undefined;
    jobs.push({
      title: entry.position,
      company: entry.company ?? "",
      location: entry.location ?? "",
      description: entry.description ? htmlToText(entry.description) : "",
      url: entry.url,
      postedDate: entry.date,
      salary,
      isRemote: true,
      workplaceType: "remote",
    });
  }
  return jobs;
}

export async function searchRemoteOkJobs(
  queries: PortalQuery[],
  options: { signal?: AbortSignal; apiUrl?: string } = {},
): Promise<PortalSearchResult> {
  const jobs: JobDetails[] = [];
  const errors: { token: string; reason: string }[] = [];

  let all: JobDetails[] | null = null;
  let fetchError: string | null = null;
  try {
    const response = await fetch(options.apiUrl || REMOTEOK_API_URL, {
      headers: { Accept: "application/json" },
      signal: options.signal ?? AbortSignal.timeout(30000),
    });
    if (!response.ok) {
      fetchError = `RemoteOK API failed: HTTP ${response.status}`;
    } else {
      all = parseRemoteOk(await response.json());
    }
  } catch (error) {
    fetchError = error instanceof Error ? error.message : String(error);
  }

  for (const query of queries) {
    if (!all) {
      errors.push({
        token: query.keywords || "(all)",
        reason: fetchError ?? "RemoteOK API unavailable",
      });
      continue;
    }
    jobs.push(...applyPortalQuery(all, query));
  }

  return { jobs, errors };
}

export const remoteOkProvider: PortalProvider = {
  id: "remoteok",
  label: "RemoteOK",
  search: (queries) => searchRemoteOkJobs(queries),
};
