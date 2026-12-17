// Types for the retrieval layer: the knowledge corpus and what a search
// returns from it.

export type CorpusSourceType =
  | "profile"
  | "resume"
  | "job"
  | "question"
  | "note"
  | "document"
  | "star";

export interface CorpusSource {
  sourceType: CorpusSourceType;
  sourceId: string;
  title: string;
  text: string;
}

export interface KnowledgeHit {
  id: string;
  sourceType: string;
  sourceId: string;
  title: string;
  snippet: string;
  score: number;
  vectorScore: number | null;
  keywordScore: number;
}

export interface CorpusStats {
  total: number;
  embedded: number;
  byType: Record<string, number>;
  embeddingModel?: string | null;
}

export interface ReindexResult {
  chunks: number;
  embedded: number;
  embeddingModel?: string | null;
  warning?: string;
}
