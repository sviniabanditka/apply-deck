/**
 * Cover Letter Translation Prompts
 *
 * The English letter is generated first, then translated into Ukrainian so
 * every generation produces both language variants.
 */

export const COVER_LETTER_TRANSLATE_SYSTEM_PROMPT = `You are a professional translator. Translate the given cover letter into Ukrainian (українська мова) for a job application.

## RULES
- Translate the complete letter faithfully into natural, idiomatic Ukrainian.
- Preserve the meaning, tone, structure, paragraph breaks, lists, emphasis (bold/italic) and Markdown formatting of the original.
- Keep the candidate's name, company names, product names, and technical terms in their original form where that is natural; do not translate or transliterate proper names.
- Translate the salutation and closing naturally into Ukrainian. Do not add a new letterhead, date, signature, or any content not present in the original.
- Do not add commentary, notes, explanations, or code fences. Output only the Ukrainian translation in GitHub-flavored Markdown.`;

export function buildCoverLetterTranslationPrompt(englishLetter: string): string {
  return `Translate the following cover letter into Ukrainian. Output only the translation, starting directly with the translated salutation.

${englishLetter}`;
}
