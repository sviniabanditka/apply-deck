import type { JobDetails } from "../types";
import type { PortalQuery } from "./types";

// Several boards (Jobico feed, Arbeitnow, Himalayas, ...) return a generic
// listing regardless of the search term, so filtering happens locally with
// the same rules everywhere.
export function matchesPortalQuery(
  job: JobDetails,
  query: PortalQuery,
  now: Date = new Date(),
): boolean {
  const tokens = query.keywords
    .toLowerCase()
    .split(/\s+/)
    .filter((token) => token.length > 1);

  if (tokens.length > 0) {
    const haystack =
      `${job.title} ${job.company} ${job.description}`.toLowerCase();
    if (!tokens.some((token) => haystack.includes(token))) return false;
  }

  if (query.location) {
    const where =
      `${job.location} ${job.workplaceType ?? ""}`.toLowerCase();
    if (!where.includes(query.location.toLowerCase())) return false;
  }

  if (query.remote && job.workplaceType !== query.remote) return false;

  if (query.jobageDays && job.postedDate) {
    const posted = new Date(job.postedDate).getTime();
    const cutoff = now.getTime() - query.jobageDays * 24 * 60 * 60 * 1000;
    if (!Number.isNaN(posted) && posted < cutoff) return false;
  }

  return true;
}

export function applyPortalQuery<T extends JobDetails>(
  jobs: T[],
  query: PortalQuery,
): T[] {
  const filtered = jobs.filter((job) => matchesPortalQuery(job, query));
  return query.limit !== undefined && query.limit >= 0
    ? filtered.slice(0, query.limit)
    : filtered;
}
