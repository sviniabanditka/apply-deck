// freehire.me public REST API (JSON, no key). Ported from the original CLI
// freehire-search CLI: one call returns full descriptions, so there is no
// per-posting detail pass.
import type { JobDetails } from "../types";
import type { PortalProvider, PortalQuery, PortalSearchResult } from "./types";

export const DEFAULT_FREEHIRE_BASE_URL = "https://freehire.me";
export const FREEHIRE_SEARCH_PATH = "/api/v1/agent/jobs/search";

export const freehireBaseUrl = (): string => {
  const raw = (process.env.FREEHIRE_API_URL ?? "").trim();
  return (raw || DEFAULT_FREEHIRE_BASE_URL).replace(/\/+$/, "");
};

export interface FreehireJob {
  public_slug: string;
  url: string;
  title: string;
  company: string;
  location: string;
  description: string;
  work_mode?: string;
  posted_at: string | null;
  enrichment?: {
    employment_type?: string;
    salary_min?: number;
    salary_max?: number;
    salary_currency?: string;
  };
}

export interface FreehireEnvelope {
  data?: FreehireJob[];
  meta?: { total?: number };
  error?: string;
}

export function buildFreehireSearchUrl(
  query: PortalQuery,
  baseUrl = freehireBaseUrl(),
): string {
  const params = new URLSearchParams();
  if (query.keywords) params.set("q", query.keywords);
  params.set("limit", String(query.limit ?? 20));
  params.set("offset", "0");
  params.set("semantic_ratio", "0");
  params.set("include_description", "true");
  params.set("description_format", "text");
  if (query.jobageDays && query.jobageDays > 0 && query.jobageDays < 9999) {
    params.set("posted_within_days", String(query.jobageDays));
  }
  if (query.remote) params.set("work_mode", query.remote);
  return `${baseUrl}${FREEHIRE_SEARCH_PATH}?${params.toString()}`;
}

const formatSalary = (job: FreehireJob): string | undefined => {
  const enrichment = job.enrichment;
  if (!enrichment) return undefined;
  if (enrichment.salary_min == null && enrichment.salary_max == null) {
    return undefined;
  }
  const currency = enrichment.salary_currency
    ? `${enrichment.salary_currency} `
    : "";
  if (enrichment.salary_min != null && enrichment.salary_max != null) {
    return `${currency}${enrichment.salary_min}–${enrichment.salary_max}`;
  }
  return `${currency}${enrichment.salary_min ?? enrichment.salary_max}`;
};

export function mapFreehireJob(job: FreehireJob): JobDetails {
  return {
    title: job.title || "(untitled)",
    company: job.company || "",
    location: job.location || "",
    description: job.description || "",
    url: job.url,
    postedDate: job.posted_at ?? undefined,
    salary: formatSalary(job),
    employmentType: job.enrichment?.employment_type,
    isRemote: job.work_mode === "remote",
    workplaceType: job.work_mode,
  };
}

async function apiGet(
  url: string,
  signal?: AbortSignal,
): Promise<FreehireEnvelope> {
  const response = await fetch(url, {
    headers: {
      "User-Agent": "job-search-system/1.0 (+https://freehire.me)",
      Accept: "application/json",
    },
    redirect: "follow",
    signal: signal ?? AbortSignal.timeout(15000),
  });
  if (!response.ok) {
    throw new Error(
      `freehire API request failed: ${response.status} ${response.statusText}`,
    );
  }
  return (await response.json()) as FreehireEnvelope;
}

export async function searchFreehireJobs(
  queries: PortalQuery[],
  options: { signal?: AbortSignal } = {},
): Promise<PortalSearchResult> {
  const jobs: JobDetails[] = [];
  const errors: { token: string; reason: string }[] = [];

  for (const query of queries) {
    try {
      const envelope = await apiGet(
        buildFreehireSearchUrl(query),
        options.signal,
      );
      for (const job of envelope.data ?? []) {
        jobs.push(mapFreehireJob(job));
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

export const freehireProvider: PortalProvider = {
  id: "freehire",
  label: "freehire.me",
  search: (queries) => searchFreehireJobs(queries),
};
