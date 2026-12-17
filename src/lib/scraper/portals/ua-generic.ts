import type { PortalProvider } from "./types";
import { defineGenericPortal, searchGenericPortal } from "./generic";

// Work.ua and Robota.ua sit behind Cloudflare bot protection and load
// listings client-side. The generic provider tries a plain fetch first and
// falls back to the browser-fetch sidecar; a still-blocked page becomes a
// clear source error instead of silently returning nothing.
export const workUaProvider: PortalProvider = {
  id: "workua",
  label: "Work.ua",
  async search(queries) {
    const result = await searchGenericPortal(
      "Work.ua",
      (query) =>
        `https://www.work.ua/jobs/?search=${encodeURIComponent(query.keywords)}`,
      "https://www.work.ua",
      /\/jobs\/(\d+)\/?(?:\?|$)/,
      queries,
    );
    // Work.ua titles arrive as "<Title>, вакансія від <date>" — drop the tail.
    for (const job of result.jobs) {
      job.title = job.title.replace(/,\s*вакансія від.*$/i, "").trim();
    }
    return result;
  },
};

export const robotaUaProvider = defineGenericPortal(
  "robotaua",
  "Robota.ua",
  (query) =>
    `https://robota.ua/jobs?search=${encodeURIComponent(query.keywords)}`,
  "https://robota.ua",
  /(?:vacancy|jobs)\/(\d+)/i,
);
