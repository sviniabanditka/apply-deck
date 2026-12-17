import pLimit from "p-limit";
import type { JobDetails } from "../types";
import type { PortalProvider, PortalQuery, PortalSearchResult } from "./types";
import { cleanText, fetchHtml, htmlToText } from "./html";

export const DOU_BASE_URL = "https://jobs.dou.ua";

export function buildDouSearchUrl(query: PortalQuery): string {
  const params = new URLSearchParams();
  if (query.keywords) params.set("search", query.keywords);
  return `${DOU_BASE_URL}/vacancies/?${params.toString()}`;
}

const UA_MONTHS: Record<string, number> = {
  січня: 0,
  лютого: 1,
  березня: 2,
  квітня: 3,
  травня: 4,
  червня: 5,
  липня: 6,
  серпня: 7,
  вересня: 8,
  жовтня: 9,
  листопада: 10,
  грудня: 11,
};

// DOU listing dates are "10 грудня" (no year). Resolve against today: a month
// still ahead of us belongs to last year.
export function parseDouShortDate(
  text: string,
  now: Date = new Date(),
): string | undefined {
  const match = text.match(/(\d{1,2})\s+([а-яіїєґ]+)/i);
  if (!match) return undefined;
  const month = UA_MONTHS[match[2].toLowerCase()];
  if (month === undefined) return undefined;
  const day = parseInt(match[1], 10);
  let year = now.getFullYear();
  if (month > now.getMonth()) year -= 1;
  const date = new Date(Date.UTC(year, month, day));
  return Number.isNaN(date.getTime()) ? undefined : date.toISOString();
}

export interface DouCard {
  id: string;
  title: string;
  company: string;
  url: string;
  location: string;
  salary?: string;
  postedDate?: string;
  snippet: string;
}

export function parseDouCards(html: string): DouCard[] {
  const cards: DouCard[] = [];
  const chunks = html.split(/<li class="l-vacancy">/).slice(1);

  for (const chunk of chunks) {
    const link = chunk.match(/<a class="vt" href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/i);
    if (!link) continue;
    const url = link[1];
    const id = url.match(/\/vacancies\/(\d+)\/?$/)?.[1] ?? url;
    const title = cleanText(link[2]);

    const company =
      chunk
        .match(/class="company"[^>]*>([\s\S]*?)<\/a>/i)?.[1]
        .replace(/<img[^>]*>/g, "") ?? "";
    const salary = chunk.match(/class="salary">([\s\S]*?)<\/span>/i)?.[1];
    const city = chunk.match(/class="cities[^"]*"[^>]*>([\s\S]*?)<\/span>/i)?.[1];
    const snippet =
      chunk.match(/class="sh-info">([\s\S]*?)<\/div>/i)?.[1] ?? "";
    const dateText = chunk.match(/class="date">([\s\S]*?)<\/div>/i)?.[1] ?? "";

    cards.push({
      id,
      title,
      company: cleanText(company),
      url,
      location: cleanText(city ?? ""),
      salary: salary ? cleanText(salary) : undefined,
      postedDate: parseDouShortDate(cleanText(dateText)),
      snippet: cleanText(snippet),
    });
  }
  return cards;
}

export function parseDouDetail(html: string): string {
  const section = html.match(
    /class="[^"]*b-typo[^"]*vacancy-section[^"]*"[^>]*>([\s\S]*?)<\/div>\s*<\/div>/i,
  )?.[1];
  if (section) return htmlToText(section);
  const fallback = html.match(
    /class="[^"]*vacancy-section[^"]*"[^>]*>([\s\S]*?)<\/div>/i,
  )?.[1];
  return fallback ? htmlToText(fallback) : "";
}

export function mapDouCard(card: DouCard, description: string): JobDetails {
  return {
    title: card.title,
    company: card.company,
    location: card.location,
    description: description || card.snippet,
    url: card.url,
    postedDate: card.postedDate,
    salary: card.salary,
  };
}

export async function searchDouJobs(
  queries: PortalQuery[],
  options: { signal?: AbortSignal; detailConcurrency?: number } = {},
): Promise<PortalSearchResult> {
  const jobs: JobDetails[] = [];
  const errors: { token: string; reason: string }[] = [];
  const limit = pLimit(options.detailConcurrency ?? 3);

  for (const query of queries) {
    try {
      const { html, status } = await fetchHtml(
        buildDouSearchUrl(query),
        options.signal,
      );
      if (status !== 200) {
        throw new Error(`DOU search failed: HTTP ${status}`);
      }
      let cards = parseDouCards(html);
      if (query.limit !== undefined && query.limit >= 0) {
        cards = cards.slice(0, query.limit);
      }
      if (query.location) {
        const wanted = query.location.toLowerCase();
        cards = cards.filter((card) =>
          card.location.toLowerCase().includes(wanted),
        );
      }

      const mapped = await Promise.all(
        cards.map((card) =>
          limit(async () => {
            if (options.signal?.aborted) return null;
            let description = "";
            try {
              const detail = await fetchHtml(card.url, options.signal);
              if (detail.status === 200) {
                description = parseDouDetail(detail.html);
              }
            } catch {
              // Snippet fallback below.
            }
            return mapDouCard(card, description);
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

export const douProvider: PortalProvider = {
  id: "dou",
  label: "DOU.ua",
  search: (queries) => searchDouJobs(queries),
};
