import { extractTerms } from "@/lib/documents/ats";

// Hybrid scoring: cosine similarity when both sides have an embedding, lexical
// coverage always. With no embedding the lexical score is the whole score,
// which is what keeps search working on a machine with no embedding model.

const VECTOR_WEIGHT = 0.65;
const KEYWORD_WEIGHT = 0.35;

export function cosineSimilarity(a: number[], b: number[]): number {
  if (a.length === 0 || a.length !== b.length) return 0;
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  if (normA === 0 || normB === 0) return 0;
  return dot / (Math.sqrt(normA) * Math.sqrt(normB));
}

// Cosine lives in [-1, 1]; retrieval wants [0, 1].
export const normalizeCosine = (value: number): number => (value + 1) / 2;

export function keywordCoverage(queryTerms: string[], content: string): number {
  if (queryTerms.length === 0) return 0;
  const haystack = content.toLowerCase();
  let present = 0;
  for (const term of queryTerms) {
    if (haystack.includes(term)) present++;
  }
  return present / queryTerms.length;
}

export interface RankableChunk {
  id: string;
  content: string;
  embedding?: number[] | null;
}

export interface RankedChunk {
  id: string;
  score: number;
  vectorScore: number | null;
  keywordScore: number;
}

export function rankChunks(
  query: string,
  queryVector: number[] | null,
  chunks: RankableChunk[],
  limit = 10,
): RankedChunk[] {
  const terms = extractTerms(query, 12);

  return chunks
    .map((chunk) => {
      const keywordScore = keywordCoverage(terms, chunk.content);
      const vectorScore =
        queryVector && chunk.embedding && chunk.embedding.length === queryVector.length
          ? normalizeCosine(cosineSimilarity(queryVector, chunk.embedding))
          : null;
      const score =
        vectorScore === null
          ? keywordScore
          : VECTOR_WEIGHT * vectorScore + KEYWORD_WEIGHT * keywordScore;
      return { id: chunk.id, score, vectorScore, keywordScore };
    })
    .filter((chunk) => chunk.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit);
}

// A readable window around the first query term in the content.
export function buildSnippet(
  content: string,
  query: string,
  maxChars = 220,
): string {
  const terms = extractTerms(query, 8);
  const lower = content.toLowerCase();

  let index = -1;
  for (const term of terms) {
    const found = lower.indexOf(term);
    if (found !== -1 && (index === -1 || found < index)) index = found;
  }

  if (index === -1) {
    return content.length > maxChars
      ? `${content.slice(0, maxChars)}…`
      : content;
  }

  const start = Math.max(0, index - 80);
  const end = Math.min(content.length, start + maxChars);
  return `${start > 0 ? "…" : ""}${content.slice(start, end)}${
    end < content.length ? "…" : ""
  }`;
}
