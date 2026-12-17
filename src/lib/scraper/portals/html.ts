// Shared HTML fetching/parsing for the Ukrainian portal scrapers.

export const PORTAL_UA =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36";

const decodeEntities = (text: string): string =>
  text
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_m, dec) => {
      const cp = parseInt(dec, 10);
      return cp >= 0 && cp <= 0x10ffff ? String.fromCodePoint(cp) : "";
    })
    .replace(/&#x([0-9a-fA-F]+);/g, (_m, hex) => {
      const cp = parseInt(hex, 16);
      return cp >= 0 && cp <= 0x10ffff ? String.fromCodePoint(cp) : "";
    });

export function stripTags(html: string): string {
  return html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
}

export function cleanText(html: string): string {
  // Decode first so entities like &nbsp; become whitespace the collapse+trim
  // in stripTags can remove (a leading "&nbsp;Acme" would otherwise survive).
  return stripTags(decodeEntities(html));
}

/** HTML fragment to readable plain text, keeping block breaks as newlines. */
export function htmlToText(html: string): string {
  const withBreaks = html
    .replace(/<\s*br\s*\/?>/gi, "\n")
    .replace(/<\/(p|li|ul|ol|div|h\d|tr)>/gi, "\n")
    .replace(/<li[^>]*>/gi, "\n• ");
  return decodeEntities(stripTags(withBreaks))
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export interface HtmlFetchResult {
  html: string;
  status: number;
}

export async function fetchHtml(
  url: string,
  signal?: AbortSignal,
): Promise<HtmlFetchResult> {
  const maxRetries = 3;
  let delay = 500;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    const response = await fetch(url, {
      headers: {
        "User-Agent": PORTAL_UA,
        Accept:
          "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
        "Accept-Language": "uk-UA,uk;q=0.9,en;q=0.8",
      },
      redirect: "follow",
      signal: signal ?? AbortSignal.timeout(20000),
    });
    if (response.status === 429 || response.status >= 500) {
      if (attempt === maxRetries) {
        return { html: "", status: response.status };
      }
      await new Promise((resolve) => setTimeout(resolve, delay));
      delay = Math.min(delay * 2, 8000);
      continue;
    }
    return { html: await response.text(), status: response.status };
  }
  return { html: "", status: 0 };
}

const BLOCKED_MARKERS = [
  "just a moment",
  "__cf_chl",
  "cf-challenge",
  "attention required",
  "enable javascript and cookies to continue",
];

/** Cloudflare-style bot walls answer 403 with a JS challenge page. */
export function looksBlocked(html: string, status: number): boolean {
  if (status === 403) return true;
  const head = html.slice(0, 4000).toLowerCase();
  return BLOCKED_MARKERS.some((marker) => head.includes(marker));
}

export interface AnchorJob {
  id: string;
  title: string;
  url: string;
}

/**
 * Last-resort extraction for boards whose markup we cannot verify: vacancy
 * anchors by id pattern, titled by their link text or title attribute.
 */
export function parseAnchorJobs(
  html: string,
  baseUrl: string,
  idPattern: RegExp,
): AnchorJob[] {
  const seen = new Set<string>();
  const jobs: AnchorJob[] = [];
  const anchorRe = /<a\b([^>]*)>([\s\S]*?)<\/a>/gi;
  let match: RegExpExecArray | null;

  while ((match = anchorRe.exec(html)) !== null) {
    const attrs = match[1];
    const hrefMatch = attrs.match(/href="([^"]+)"/i);
    if (!hrefMatch) continue;
    const idMatch = hrefMatch[1].match(idPattern);
    if (!idMatch) continue;

    const id = idMatch[1];
    if (seen.has(id)) continue;

    const titleAttr = attrs.match(/title="([^"]+)"/i)?.[1];
    const title = cleanText(titleAttr ?? match[2]);
    if (!title || title.length < 5) continue;

    seen.add(id);
    const url = hrefMatch[1].startsWith("http")
      ? hrefMatch[1].split("?")[0]
      : `${baseUrl}${hrefMatch[1].split("?")[0]}`;
    jobs.push({ id, title, url });
  }
  return jobs;
}
