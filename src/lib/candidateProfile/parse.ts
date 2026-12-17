// Extracts the structured bits out of the candidate-profile markdown so an
// imported profile is not just three blobs of text. Everything it cannot parse
// stays in the markdown and is editable in the UI.
import type {
  CandidateLanguage,
  CandidatePreferences,
} from "../../models/candidateProfile.model";

export interface ParsedCandidateProfile {
  fullName: string;
  email: string;
  phone: string;
  location: string;
  preferences: Partial<CandidatePreferences>;
}

/** First `- **Label:** value` line, with inline HTML comments stripped. */
export function extractField(markdown: string, label: string): string {
  const pattern = new RegExp(
    `^\\s*[-*]\\s*\\*\\*${label}:\\*\\*\\s*(.+)$`,
    "mi",
  );
  const match = markdown.match(pattern);
  if (!match) return "";
  return match[1].replace(/<!--.*?-->/g, "").trim();
}

/** Rows of the `### Languages` markdown table, ignoring header and separator. */
export function extractLanguages(markdown: string): CandidateLanguage[] {
  const section = markdown
    .split(/^### Languages\s*$/m)[1]
    ?.split(/^##+ /m)[0];
  if (!section) return [];

  const languages: CandidateLanguage[] = [];
  for (const line of section.split("\n")) {
    const cells = line.split("|").map((cell) => cell.trim());
    // "| Ukrainian | C1 | |" -> ["", "Ukrainian", "C1", "", ""]
    const language = cells[1] ?? "";
    const level = cells[2] ?? "";
    if (!language || !level) continue;
    if (language.toLowerCase() === "language") continue;
    if (/^-+$/.test(language)) continue;
    languages.push({ language, level });
  }
  return languages;
}

export function parseCandidateProfileMarkdown(input: {
  profileMarkdown: string;
  behavioralMarkdown?: string;
  writingStyleMarkdown?: string;
}): ParsedCandidateProfile {
  const markdown = input.profileMarkdown;

  const location = extractField(markdown, "City") || extractField(markdown, "Location");
  const salaryBaseline = extractField(markdown, "Salary baseline");
  const constraints = extractField(markdown, "Constraints");
  const languages = extractLanguages(markdown);

  const preferences: Partial<CandidatePreferences> = {};
  if (salaryBaseline) preferences.salaryBaseline = salaryBaseline;
  if (languages.length > 0) preferences.languages = languages;
  if (constraints) preferences.dealBreakers = [constraints];

  return {
    fullName: extractField(markdown, "Name"),
    email: extractField(markdown, "Email"),
    phone: extractField(markdown, "Phone"),
    location,
    preferences,
  };
}
