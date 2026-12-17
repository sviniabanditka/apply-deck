// Server-side page fetching for the agent chat's fetch_job_url tool. Plain
// HTTP first, then the browser-fetch sidecar for JS-rendered or bot-walled
// pages, then readable-text and schema.org JobPosting extraction.
import {
  cleanText,
  htmlToText,
  looksBlocked,
  PORTAL_UA,
} from "@/lib/scraper/portals/html";
import { fetchRenderedHtml } from "@/lib/scraper/portals/browserFetch";

export interface FetchedJobPage {
  ok: boolean;
  url: string;
  finalUrl?: string;
  title?: string;
  company?: string;
  jobTitle?: string;
  location?: string;
  postedDate?: string;
  employmentType?: string;
  description?: string;
  text?: string;
  truncated?: boolean;
  error?: string;
}

const MAX_TEXT_CHARS = 12000;

// Refuse obvious local-network targets: the tool reads arbitrary user URLs,
// and the server (and the browser sidecar) also sits inside a private network.
export function isFetchableUrl(raw: string): boolean {
  let parsed: URL;
  try {
    parsed = new URL(raw);
  } catch {
    return false;
  }
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return false;
  const host = parsed.hostname.toLowerCase();
  if (
    host === "localhost" ||
    host.endsWith(".local") ||
    host.endsWith(".internal") ||
    host === "0.0.0.0" ||
    host === "::1" ||
    host === "[::1]"
  ) {
    return false;
  }
  if (
    /^127\./.test(host) ||
    /^10\./.test(host) ||
    /^192\.168\./.test(host) ||
    /^169\.254\./.test(host) ||
    /^172\.(1[6-9]|2\d|3[01])\./.test(host)
  ) {
    return false;
  }
  return true;
}

function walkJsonLd(node: unknown, visit: (value: any) => void): void {
  if (Array.isArray(node)) {
    for (const entry of node) walkJsonLd(entry, visit);
  } else if (node && typeof node === "object") {
    visit(node);
    const graph = (node as any)["@graph"];
    if (graph) walkJsonLd(graph, visit);
  }
}

export function extractJobPosting(html: string): Record<string, any> | null {
  const scripts = html.matchAll(
    /<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi,
  );
  for (const script of scripts) {
    let parsed: unknown;
    try {
      parsed = JSON.parse(script[1]);
    } catch {
      continue;
    }
    let found: Record<string, any> | null = null;
    walkJsonLd(parsed, (node) => {
      if (found) return;
      const type = node["@type"];
      const types = Array.isArray(type) ? type : [type];
      if (types.includes("JobPosting")) found = node;
    });
    if (found) return found;
  }
  return null;
}

function jsonLdLocation(posting: any): string | undefined {
  const place = Array.isArray(posting.jobLocation)
    ? posting.jobLocation[0]
    : posting.jobLocation;
  const address = place?.address;
  if (!address) return undefined;
  if (typeof address === "string") return address;
  const parts = [address.addressLocality, address.addressRegion, address.addressCountry]
    .filter(Boolean)
    .map(String);
  return parts.length > 0 ? [...new Set(parts)].join(", ") : undefined;
}

export function extractJobPage(html: string, url: string): FetchedJobPage {
  const title = cleanText(html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] ?? "");
  const posting = extractJobPosting(html);

  const stripped = html
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<noscript[\s\S]*?<\/noscript>/gi, " ")
    .replace(/<svg[\s\S]*?<\/svg>/gi, " ")
    .replace(/<nav[\s\S]*?<\/nav>/gi, " ")
    .replace(/<header[\s\S]*?<\/header>/gi, " ")
    .replace(/<footer[\s\S]*?<\/footer>/gi, " ");
  const bodyText = htmlToText(stripped)
    .replace(/\n{3,}/g, "\n\n")
    .trim();

  const description = posting?.description
    ? htmlToText(String(posting.description))
    : undefined;
  const text = (description && description.length > bodyText.length * 0.5
    ? `${title}\n\n${description}`
    : bodyText || title
  ).trim();
  const truncated = text.length > MAX_TEXT_CHARS;

  return {
    ok: true,
    url,
    title: title || undefined,
    company: posting?.hiringOrganization?.name
      ? String(posting.hiringOrganization.name)
      : undefined,
    jobTitle: posting?.title ? String(posting.title) : undefined,
    location: posting ? jsonLdLocation(posting) : undefined,
    postedDate: posting?.datePosted ? String(posting.datePosted) : undefined,
    employmentType: posting?.employmentType
      ? Array.isArray(posting.employmentType)
        ? posting.employmentType.join(", ")
        : String(posting.employmentType)
      : undefined,
    description: description || text,
    text: truncated ? text.slice(0, MAX_TEXT_CHARS) : text,
    truncated: truncated || undefined,
  };
}

export async function fetchJobPage(
  rawUrl: string,
  signal?: AbortSignal,
): Promise<FetchedJobPage> {
  if (!isFetchableUrl(rawUrl)) {
    return { ok: false, url: rawUrl, error: "Only public http(s) URLs can be fetched." };
  }

  let html = "";
  let status = 0;
  let finalUrl = rawUrl;

  try {
    const response = await fetch(rawUrl, {
      headers: {
        "User-Agent": PORTAL_UA,
        Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
        "Accept-Language": "en-US,en;q=0.9,uk-UA;q=0.8",
      },
      redirect: "follow",
      signal: signal ?? AbortSignal.timeout(20000),
    });
    status = response.status;
    finalUrl = response.url || rawUrl;
    if (response.ok) html = await response.text();
  } catch {
    // Plain fetch failed; the browser fallback below gets its chance.
  }

  const plainUsable =
    status >= 200 &&
    status < 300 &&
    !looksBlocked(html, status) &&
    html.length > 400;

  if (!plainUsable) {
    const rendered = await fetchRenderedHtml(rawUrl, { signal }).catch(() => null);
    if (rendered && rendered.status >= 200 && rendered.status < 400 &&
        !looksBlocked(rendered.html, rendered.status)) {
      html = rendered.html;
      status = rendered.status;
    }
  }

  if (!html) {
    return {
      ok: false,
      url: rawUrl,
      error: `Could not open the page (HTTP ${status || "no response"}).`,
    };
  }

  const extracted = extractJobPage(html, rawUrl);
  const extractedText = extracted.text ?? "";
  if (extractedText.length < 120) {
    return {
      ok: false,
      url: rawUrl,
      finalUrl,
      error:
        "The page opened but contained almost no readable text (likely a login wall or a script-only page).",
    };
  }
  return { ...extracted, finalUrl };
}
