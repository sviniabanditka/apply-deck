// Client for the browser-fetch sidecar (services/browser-fetch). Boards that
// need JavaScript or answer bot challenges to plain HTTP fetches are rendered
// in headless Chromium there; this returns the final HTML to the parsers.
import type { HtmlFetchResult } from "./html";

export const browserFetchBaseUrl = (): string | null => {
  const raw = (process.env.BROWSER_FETCH_URL || "").trim();
  return raw ? raw.replace(/\/+$/, "") : null;
};

export async function fetchRenderedHtml(
  url: string,
  options: { signal?: AbortSignal; settleMs?: number } = {},
): Promise<HtmlFetchResult | null> {
  const baseUrl = browserFetchBaseUrl();
  if (!baseUrl) return null;

  try {
    const response = await fetch(`${baseUrl}/fetch`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        url,
        timeoutMs: 45000,
        settleMs: options.settleMs ?? 4000,
      }),
      signal: options.signal ?? AbortSignal.timeout(90000),
    });
    if (!response.ok) return null;
    const data = await response.json();
    if (typeof data?.html !== "string") return null;
    return { html: data.html, status: Number(data.status) || 200 };
  } catch {
    return null;
  }
}
