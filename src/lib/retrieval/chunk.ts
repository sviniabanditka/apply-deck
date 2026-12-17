import { createHash } from "crypto";

export const DEFAULT_CHUNK_CHARS = 800;
export const DEFAULT_CHUNK_OVERLAP = 100;

const normalize = (text: string): string =>
  text
    .replace(/\r\n/g, "\n")
    .replace(/[ \t]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();

/**
 * Splits text into ~maxChars chunks on paragraph boundaries, carrying a short
 * overlap so a sentence that straddles a boundary is still retrievable. A
 * single paragraph longer than maxChars is hard-split.
 */
export function chunkText(
  text: string,
  options: { maxChars?: number; overlap?: number } = {},
): string[] {
  const maxChars = Math.max(100, options.maxChars ?? DEFAULT_CHUNK_CHARS);
  const overlap = Math.min(
    Math.max(0, options.overlap ?? DEFAULT_CHUNK_OVERLAP),
    Math.floor(maxChars / 2),
  );

  const normalized = normalize(text);
  if (!normalized) return [];
  if (normalized.length <= maxChars) return [normalized];

  const chunks: string[] = [];
  let current = "";

  const flush = () => {
    if (current.trim()) chunks.push(current.trim());
    current = "";
  };

  for (const paragraph of normalized.split(/\n\n+/)) {
    if (paragraph.length > maxChars) {
      flush();
      const step = Math.max(1, maxChars - overlap);
      for (let start = 0; start < paragraph.length; start += step) {
        chunks.push(paragraph.slice(start, start + maxChars));
      }
      continue;
    }

    const candidate = current ? `${current}\n\n${paragraph}` : paragraph;
    if (candidate.length > maxChars) {
      const tail = overlap > 0 ? current.slice(-overlap) : "";
      flush();
      current =
        tail && tail.length + paragraph.length + 2 <= maxChars
          ? `${tail}\n\n${paragraph}`
          : paragraph;
    } else {
      current = candidate;
    }
  }
  flush();

  return chunks;
}

export const hashContent = (text: string): string =>
  createHash("sha256").update(text).digest("hex");
