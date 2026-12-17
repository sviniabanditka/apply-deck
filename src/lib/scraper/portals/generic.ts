import type { JobDetails } from "../types";
import type { PortalProvider, PortalQuery, PortalSearchResult } from "./types";
import { fetchHtml, looksBlocked, parseAnchorJobs, type HtmlFetchResult } from "./html";
import { fetchRenderedHtml } from "./browserFetch";

// Best-effort providers for boards that need a real browser. Layered fetch:
// plain HTTP first; when that is bot-blocked or yields no listings (a JS
// app shell), retry through the browser-fetch sidecar. A still-blocked page
// becomes a clear source error; other channels in the run still complete.
export async function searchGenericPortal(
  label: string,
  buildUrl: (query: PortalQuery) => string,
  baseUrl: string,
  idPattern: RegExp,
  queries: PortalQuery[],
  signal?: AbortSignal,
): Promise<PortalSearchResult> {
  const jobs: JobDetails[] = [];
  const errors: { token: string; reason: string }[] = [];

  for (const query of queries) {
    const url = buildUrl(query);
    try {
      let result = await fetchHtml(url, signal);
      let anchors = looksBlocked(result.html, result.status)
        ? []
        : parseAnchorJobs(result.html, baseUrl, idPattern);

      if (looksBlocked(result.html, result.status) || anchors.length === 0) {
        const rendered: HtmlFetchResult | null = await fetchRenderedHtml(
          url,
          { signal },
        ).catch(() => null);
        if (rendered && !looksBlocked(rendered.html, rendered.status)) {
          result = rendered;
          anchors = parseAnchorJobs(rendered.html, baseUrl, idPattern);
        } else if (looksBlocked(result.html, result.status)) {
          throw new Error(
            `${label} blocked the request with bot protection (HTTP ${result.status}); browser fetch could not pass it either`,
          );
        }
      }

      if (result.status !== 200 && anchors.length === 0) {
        throw new Error(`${label} search failed: HTTP ${result.status}`);
      }

      if (query.limit !== undefined && query.limit >= 0) {
        anchors = anchors.slice(0, query.limit);
      }
      for (const anchor of anchors) {
        jobs.push({
          title: anchor.title,
          company: "",
          location: query.location ?? "",
          description: "",
          url: anchor.url,
        });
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

export const defineGenericPortal = (
  id: PortalProvider["id"],
  label: string,
  buildUrl: (query: PortalQuery) => string,
  baseUrl: string,
  idPattern: RegExp,
): PortalProvider => ({
  id,
  label,
  search: (queries) =>
    searchGenericPortal(label, buildUrl, baseUrl, idPattern, queries),
});

const define = (
  id: PortalProvider["id"],
  label: string,
  buildUrl: (query: PortalQuery) => string,
  baseUrl: string,
  idPattern: RegExp,
): PortalProvider => ({
  id,
  label,
  search: (queries) =>
    searchGenericPortal(label, buildUrl, baseUrl, idPattern, queries),
});

const q = (value: string) => encodeURIComponent(value);

export const jobgetherProvider = define(
  "jobgether",
  "Jobgether",
  (query) => `https://jobgether.com/?search=${q(query.keywords)}`,
  "https://jobgether.com",
  /\/jobs?\/([a-z0-9\-]+)/i,
);

export const remoteRocketshipProvider = define(
  "remoterocketship",
  "Remote Rocketship",
  (query) =>
    `https://www.remoterocketship.com/search-jobs-by-title/?search=${q(query.keywords)}`,
  "https://www.remoterocketship.com",
  // Their /jobs/<slug>/ links are category pages, not postings; only real
  // posting URLs under /remote-jobs/ count. (Listings currently load via a
  // client-side search API, so this usually yields no anchors yet.)
  /\/remote-jobs\/([a-z0-9\-]+)/i,
);

export const wttjProvider = define(
  "wttj",
  "Welcome to the Jungle",
  (query) =>
    `https://www.welcometothejungle.com/en/jobs?search=${q(query.keywords)}`,
  "https://www.welcometothejungle.com",
  /\/en\/jobs\/([a-z0-9\-]+)/i,
);

export const indeedProvider = define(
  "indeed",
  "Indeed",
  (query) =>
    `https://www.indeed.com/jobs?q=${q(query.keywords)}&l=Remote&sort=date`,
  "https://www.indeed.com",
  /(?:jk=|\/jobs\/)([A-Za-z0-9\-]+)/i,
);

export const flexjobsProvider = define(
  "flexjobs",
  "FlexJobs",
  (query) => `https://www.flexjobs.com/search?query=${q(query.keywords)}`,
  "https://www.flexjobs.com",
  /(?:jobs?|listing)\/([a-z0-9\-]+)/i,
);

export const fractionalJobsProvider = define(
  "fractionaljobs",
  "Fractional Jobs",
  () => "https://fractionaljobs.io/talent",
  "https://fractionaljobs.io",
  /\/jobs?\/([a-z0-9\-]+)/i,
);

export const goFractionalProvider = define(
  "gofractional",
  "GoFractional",
  (query) => `https://gofractional.com/jobs?search=${q(query.keywords)}`,
  "https://gofractional.com",
  /\/jobs?\/([a-z0-9\-]+)/i,
);

export const euresProvider = define(
  "eures",
  "EURES",
  (query) => `https://eures.europa.eu/jobs_en?search=${q(query.keywords)}`,
  "https://eures.europa.eu",
  /(?:jobs|vacanc\w*)\/([a-z0-9\-]+)/i,
);

export const stepstoneProvider = define(
  "stepstone",
  "StepStone",
  (query) => `https://www.stepstone.de/jobsuche.html?k=${q(query.keywords)}`,
  "https://www.stepstone.de",
  /(?:jobsuche|stellenangebote)\/([a-z0-9\-]+)/i,
);

export const baytProvider = define(
  "bayt",
  "Bayt",
  (query) => `https://www.bayt.com/en/jobs/search/?q=${q(query.keywords)}`,
  "https://www.bayt.com",
  /(?:jobs|job)\/([a-z0-9\-]+)/i,
);
