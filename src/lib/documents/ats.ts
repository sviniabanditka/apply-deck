import type { AtsReport } from "@/models/document.model";

// Words that carry no signal for a keyword-coverage check. Kept small on
// purpose: an over-eager stoplist hides real requirements.
const STOPWORDS = new Set([
  "the", "and", "for", "with", "you", "your", "our", "are", "will", "have",
  "has", "that", "this", "from", "they", "their", "them", "what", "when",
  "where", "who", "how", "all", "any", "can", "may", "must", "need", "needs",
  "not", "but", "out", "own", "one", "two", "use", "used", "using", "new",
  "job", "role", "work", "working", "team", "teams", "company", "about",
  "into", "over", "under", "more", "most", "also", "well", "good", "great",
  "would", "should", "could", "able", "across", "within", "without", "per",
  "years", "year", "experience", "strong", "plus", "etc", "via", "a", "an",
]);

/** Frequency-ranked content terms of a text, lowercased and deduped. */
export function extractTerms(text: string, limit = 60): string[] {
  const counts = new Map<string, number>();
  for (const raw of text.toLowerCase().split(/[^a-z0-9+#.]+/)) {
    const term = raw.replace(/^\.+|\.+$/g, "");
    if (term.length < 3 || term.length > 30) continue;
    if (STOPWORDS.has(term)) continue;
    counts.set(term, (counts.get(term) ?? 0) + 1);
  }
  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, limit)
    .map(([term]) => term);
}

/**
 * How much of the posting's vocabulary the document actually covers. This is
 * the ATS view: a parser does not care how good the prose is, only whether the
 * terms it screens for are present.
 */
export function buildAtsReport(
  posting: string,
  documentText: string,
): AtsReport {
  const postingTerms = extractTerms(posting);
  const docTerms = new Set(extractTerms(documentText, 500));
  const matched = postingTerms.filter((term) => docTerms.has(term));
  const missing = postingTerms.filter((term) => !docTerms.has(term));
  const score =
    postingTerms.length === 0
      ? 100
      : Math.round((matched.length / postingTerms.length) * 100);

  return {
    score,
    matched,
    missing,
    docTerms: docTerms.size,
    postingTerms: postingTerms.length,
  };
}
