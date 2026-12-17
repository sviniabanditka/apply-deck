import MarkdownIt from "markdown-it";

// Notes are stored as HTML because the job page edits them in TipTap. The
// model writes plain text/markdown, so convert it exactly like job descriptions
// (raw HTML is escaped) and render stored HTML back to plain text for the model
// to read and edit without copying tags into the replacement text.
const md = new MarkdownIt({ html: false, linkify: false, breaks: true });
md.disable(["image", "link", "autolink"]);

export function noteMarkdownToHtml(content: string): string {
  return md.render(content.trim()).trim();
}

const ENTITIES: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: " ",
};

function decodeEntity(match: string, entity: string): string {
  const key = entity.toLowerCase();
  if (key in ENTITIES) return ENTITIES[key];
  if (entity[0] === "#") {
    const hex = key[1] === "x";
    const code = parseInt(entity.slice(hex ? 2 : 1), hex ? 16 : 10);
    if (Number.isFinite(code) && code > 0) {
      try {
        return String.fromCodePoint(code);
      } catch {
        return match;
      }
    }
  }
  return match;
}

export function noteHtmlToText(html: string): string {
  const text = html
    .replace(/<\s*br\s*\/?\s*>/gi, "\n")
    .replace(/<\s*li[^>]*>/gi, "\n- ")
    .replace(/<\s*\/\s*(?:p|div|li|h[1-6]|blockquote|pre)\s*>/gi, "\n")
    .replace(/<[^>]*>/g, "")
    .replace(/&(#x?[0-9a-f]+|[a-z]+);/gi, decodeEntity);
  return text
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}
