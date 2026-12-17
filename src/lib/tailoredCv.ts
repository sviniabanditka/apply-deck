import { removeHtmlTags } from "@/lib/ai/tools/text-processing";
import { ensureUniqueTitle } from "@/lib/resumeCopyTitle";

// Pure helpers shared by the generate_cv agent tool (result preview) and the
// save action (persisted Resume sections).

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

// Plain text from the model becomes TipTap-friendly HTML paragraphs. Each
// non-empty line is its own paragraph so the stored summary renders like a
// hand-written one; HTML in the model output is escaped, never trusted.
export function paragraphsToHtml(text: string): string {
  return text
    .split(/\n+/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => `<p>${escapeHtml(line)}</p>`)
    .join("");
}

export function experienceDescriptionToHtml(
  intro: string,
  bullets: string[],
): string {
  const parts: string[] = [];
  const cleanIntro = intro.trim();
  if (cleanIntro) parts.push(`<p>${escapeHtml(cleanIntro)}</p>`);
  const cleanBullets = bullets.map((b) => b.trim()).filter(Boolean);
  if (cleanBullets.length > 0) {
    parts.push(
      `<ul>${cleanBullets
        .map((bullet) => `<li><p>${escapeHtml(bullet)}</p></li>`)
        .join("")}</ul>`,
    );
  }
  return parts.join("");
}

export interface MasterExperienceContent {
  intro: string;
  bullets: string[];
}

// Splits the master resume's stored TipTap HTML back into its intro paragraph
// and bullet list, so a role the model omitted or returned empty can be copied
// through unchanged rather than lost.
export function parseMasterExperience(
  html: string | null | undefined,
): MasterExperienceContent {
  if (!html) return { intro: "", bullets: [] };
  const bullets = [...html.matchAll(/<li[^>]*>([\s\S]*?)<\/li>/gi)]
    .map((match) => removeHtmlTags(match[1]).replace(/^•\s*/, "").trim())
    .filter(Boolean);
  const withoutLists = html.replace(/<ul[^>]*>[\s\S]*?<\/ul>/gi, " ");
  const intro = removeHtmlTags(withoutLists)
    .replace(/^•\s*/gm, "")
    .replace(/\s+/g, " ")
    .trim();
  return { intro, bullets };
}

export interface TailoredExperience extends MasterExperienceContent {
  tailored: boolean;
}

export function pickTailoredExperience(
  masterHtml: string | null | undefined,
  entry?: { intro?: string; bullets?: string[] } | null,
): TailoredExperience {
  const intro = entry?.intro?.trim() ?? "";
  const bullets = (entry?.bullets ?? []).map((b) => b.trim()).filter(Boolean);
  if (intro || bullets.length > 0) return { intro, bullets, tailored: true };
  return { ...parseMasterExperience(masterHtml), tailored: false };
}

const titleKey = (value: string) => value.trim().replace(/\s+/g, " ").toLowerCase();

export const MAX_CV_TITLE_LENGTH = 100;

export function buildTailoredCvTitle(
  company: string | null | undefined,
  jobTitle: string | null | undefined,
  takenTitles: string[],
): string {
  const companyName = (company ?? "").trim();
  const role = (jobTitle ?? "").trim();
  const taken = new Set(takenTitles.map(titleKey));
  const isTaken = (value: string) => taken.has(titleKey(value));

  const base = companyName
    ? `CV — ${companyName}`
    : role
      ? `CV — ${role}`
      : "CV — Tailored";
  if (!isTaken(base)) return ensureUniqueTitle(base, takenTitles);

  if (
    companyName &&
    role &&
    !titleKey(base).includes(titleKey(role))
  ) {
    const withRole = `CV — ${companyName} — ${role}`;
    if (withRole.length <= MAX_CV_TITLE_LENGTH && !isTaken(withRole)) {
      return withRole;
    }
  }

  return ensureUniqueTitle(base, takenTitles);
}

export interface MasterSkillRef {
  tagId: string;
  category?: string | null;
  label: string;
}

export interface SelectedSkillRef {
  tagId: string;
  category: string | null;
  label: string;
  order: number;
}

const skillKey = (value: string) =>
  value.trim().replace(/\s+/g, " ").toLowerCase();

// The model may only narrow and reorder skills that already belong to the
// master CV. Unknown or invented labels are dropped; if nothing survives the
// full master skills list is kept so the tailored CV never ends up skill-less.
export function selectTailoredSkills(
  master: MasterSkillRef[],
  requested: string[],
): SelectedSkillRef[] {
  const byKey = new Map<string, MasterSkillRef>();
  for (const skill of master) {
    const key = skillKey(skill.label);
    if (key && !byKey.has(key)) byKey.set(key, skill);
  }

  const picked: MasterSkillRef[] = [];
  const seen = new Set<string>();
  for (const raw of requested) {
    const hit = byKey.get(skillKey(raw ?? ""));
    if (hit && !seen.has(hit.tagId)) {
      seen.add(hit.tagId);
      picked.push(hit);
    }
  }

  const chosen =
    picked.length > 0
      ? picked
      : master.filter(
          (skill, index) =>
            master.findIndex((other) => other.tagId === skill.tagId) === index,
        );

  return chosen.map((skill, index) => ({
    tagId: skill.tagId,
    category: skill.category ?? null,
    label: skill.label,
    order: index,
  }));
}
