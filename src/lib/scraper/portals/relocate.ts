import type { JobDetails } from "../types";
import type { PortalProvider, PortalQuery, PortalSearchResult } from "./types";
import { cleanText, fetchHtml } from "./html";

// Relocate.me organizes openings by skill pages (/international-jobs/php).
// The query's first keyword becomes the slug; unknown slugs simply have no
// page and yield no jobs.
export const RELOCATE_BASE_URL = "https://relocate.me";

export function relocateSlug(keywords: string): string {
  const first = keywords.trim().split(/\s+/)[0] ?? "";
  return first.toLowerCase().replace(/[^a-z0-9]/g, "");
}

export function buildRelocateUrl(query: PortalQuery): string {
  const slug = relocateSlug(query.keywords);
  return slug
    ? `${RELOCATE_BASE_URL}/international-jobs/${slug}`
    : `${RELOCATE_BASE_URL}/international-jobs`;
}

export interface RelocateCard {
  id: string;
  title: string;
  company: string;
  location: string;
  url: string;
  snippet: string;
}

export function parseRelocateCards(html: string): RelocateCard[] {
  const cards: RelocateCard[] = [];
  const chunks = html.split(/<li class="job-slot">/).slice(1);

  for (const chunk of chunks) {
    const anchor = chunk.match(
      /<a href="(\/[^"]+-\d+)" class="block">\s*<b>([\s\S]*?)<\/b>/,
    );
    if (!anchor) continue;

    const facts = [
      ...chunk.matchAll(/<p class="job-card__fact">[\s\S]*?<\/svg>\s*([^<]+)<\/p>/g),
    ].map((match) => cleanText(match[1]));
    const snippet = chunk.match(
      /<p class="job-card__preview">([\s\S]*?)<\/p>/,
    )?.[1];

    cards.push({
      id: anchor[1].split("-").pop() ?? anchor[1],
      title: cleanText(anchor[2]),
      location: facts[0] ?? "",
      company: facts[1] ?? "",
      url: `${RELOCATE_BASE_URL}${anchor[1]}`,
      snippet: snippet ? cleanText(snippet) : "",
    });
  }
  return cards;
}

export function mapRelocateCard(card: RelocateCard): JobDetails {
  return {
    title: card.title,
    company: card.company,
    location: card.location,
    description: card.snippet,
    url: card.url,
  };
}

export async function searchRelocateJobs(
  queries: PortalQuery[],
  options: { signal?: AbortSignal } = {},
): Promise<PortalSearchResult> {
  const jobs: JobDetails[] = [];
  const errors: { token: string; reason: string }[] = [];

  for (const query of queries) {
    try {
      const { html, status } = await fetchHtml(
        buildRelocateUrl(query),
        options.signal,
      );
      if (status === 404) continue;
      if (status !== 200) {
        throw new Error(`Relocate.me failed: HTTP ${status}`);
      }
      let cards = parseRelocateCards(html);
      if (query.limit !== undefined && query.limit >= 0) {
        cards = cards.slice(0, query.limit);
      }
      for (const card of cards) jobs.push(mapRelocateCard(card));
    } catch (error) {
      errors.push({
        token: query.keywords || "(all)",
        reason: error instanceof Error ? error.message : String(error),
      });
    }
  }

  return { jobs, errors };
}

export const relocateProvider: PortalProvider = {
  id: "relocate",
  label: "Relocate.me",
  search: (queries) => searchRelocateJobs(queries),
};
