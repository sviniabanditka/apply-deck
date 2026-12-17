import pLimit from "p-limit";
import type { JobDetails } from "../types";
import type { PortalProvider, PortalQuery, PortalSearchResult } from "./types";
import { cleanText, fetchHtml, htmlToText } from "./html";

export const DJINNI_BASE_URL = "https://djinni.co";

export function buildDjinniSearchUrl(query: PortalQuery): string {
  const params = new URLSearchParams();
  if (query.keywords) params.set("keywords", query.keywords);
  return `${DJINNI_BASE_URL}/jobs/?${params.toString()}`;
}

export interface DjinniCard {
  id: string;
  title: string;
  company: string;
  url: string;
  snippet: string;
}

export function parseDjinniCards(html: string): DjinniCard[] {
  const cards: DjinniCard[] = [];
  const chunks = html.split(/id="job-item-(\d+)"/).slice(1);

  for (let i = 0; i < chunks.length; i += 2) {
    const id = chunks[i];
    const chunk = chunks[i + 1] ?? "";

    const href = chunk.match(
      /href="(\/jobs\/\d+-[^"]+)"/,
    )?.[1];
    const title = chunk.match(
      /<h2 class="job-item__position[^"]*"[^>]*>([\s\S]*?)<\/h2>/i,
    )?.[1];
    if (!href || !title) continue;

    const company =
      chunk.match(
        /<span class="fs-5 text-secondary fw-medium">([\s\S]*?)<\/span>/i,
      )?.[1] ?? "";
    const snippet = chunk.match(
      /<span class="js-truncated-text"[^>]*>([\s\S]*?)<\/span>/i,
    )?.[1];

    cards.push({
      id,
      title: cleanText(title),
      company: cleanText(company),
      url: `${DJINNI_BASE_URL}${href}`,
      snippet: snippet ? cleanText(snippet) : "",
    });
  }
  return cards;
}

export interface DjinniDetailInfo {
  description: string;
  location?: string;
  salary?: string;
  postedDate?: string;
  employmentType?: string;
}

// Djinni detail pages carry a schema.org JobPosting JSON-LD block; fall back
// to the rendered description div when it is missing.
export function parseDjinniDetail(html: string): DjinniDetailInfo {
  const jsonLd = html.match(
    /<script type="application\/ld\+json">([\s\S]*?)<\/script>/i,
  )?.[1];
  if (jsonLd) {
    try {
      const data = JSON.parse(jsonLd);
      const posting = Array.isArray(data)
        ? data.find((entry) => entry?.["@type"] === "JobPosting")
        : data;
      if (posting?.["@type"] === "JobPosting") {
        const city =
          posting.jobLocation?.address?.addressLocality ??
          posting.jobLocation?.[0]?.address?.addressLocality;
        return {
          description: posting.description
            ? htmlToText(String(posting.description))
            : "",
          location: city ? String(city) : undefined,
          salary: posting.baseSalary
            ? cleanText(JSON.stringify(posting.baseSalary))
            : undefined,
          postedDate: posting.datePosted
            ? String(posting.datePosted)
            : undefined,
          employmentType: posting.employmentType
            ? String(posting.employmentType)
            : undefined,
        };
      }
    } catch {
      // Fall through to the div parser.
    }
  }

  const section = html.match(
    /class="[^"]*job-post__description[^"]*"[^>]*>([\s\S]*?)<\/div>/i,
  )?.[1];
  return { description: section ? htmlToText(section) : "" };
}

export function mapDjinniJob(
  card: DjinniCard,
  detail: DjinniDetailInfo,
): JobDetails {
  return {
    title: card.title,
    company: card.company,
    location: detail.location ?? "",
    description: detail.description || card.snippet,
    url: card.url,
    postedDate: detail.postedDate,
    salary: detail.salary,
    employmentType: detail.employmentType,
  };
}

export async function searchDjinniJobs(
  queries: PortalQuery[],
  options: { signal?: AbortSignal; detailConcurrency?: number } = {},
): Promise<PortalSearchResult> {
  const jobs: JobDetails[] = [];
  const errors: { token: string; reason: string }[] = [];
  const limit = pLimit(options.detailConcurrency ?? 3);

  for (const query of queries) {
    try {
      const { html, status } = await fetchHtml(
        buildDjinniSearchUrl(query),
        options.signal,
      );
      if (status !== 200) {
        throw new Error(`Djinni search failed: HTTP ${status}`);
      }
      let cards = parseDjinniCards(html);
      if (query.limit !== undefined && query.limit >= 0) {
        cards = cards.slice(0, query.limit);
      }

      const mapped = await Promise.all(
        cards.map((card) =>
          limit(async () => {
            if (options.signal?.aborted) return null;
            let detail: DjinniDetailInfo = { description: card.snippet };
            try {
              const detailPage = await fetchHtml(card.url, options.signal);
              if (detailPage.status === 200) {
                detail = parseDjinniDetail(detailPage.html);
              }
            } catch {
              // Snippet fallback below.
            }
            return mapDjinniJob(card, detail);
          }),
        ),
      );
      for (const job of mapped) if (job) jobs.push(job);
    } catch (error) {
      errors.push({
        token: query.keywords || "(all)",
        reason: error instanceof Error ? error.message : String(error),
      });
    }
  }

  return { jobs, errors };
}

export const djinniProvider: PortalProvider = {
  id: "djinni",
  label: "Djinni",
  search: (queries) => searchDjinniJobs(queries),
};
