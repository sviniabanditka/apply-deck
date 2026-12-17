import prisma from "@/lib/db";
import { getEmbeddingProvider } from "./embeddings";
import { buildSnippet, rankChunks } from "./score";
import { KnowledgeHit } from "@/models/knowledge.model";

const parseJson = (value: string | null): any => {
  if (!value) return null;
  try {
    return JSON.parse(value);
  } catch {
    return null;
  }
};

// Search core shared by the Knowledge page action and the interview copilot.
// Ownership is the caller's responsibility to scope by userId.
export async function searchKnowledgeForUser(
  userId: string,
  query: string,
  limit = 10,
): Promise<KnowledgeHit[]> {
  const trimmed = query.trim();
  if (trimmed.length < 2) return [];

  let queryVector: number[] | null = null;
  try {
    const provider = await getEmbeddingProvider(userId);
    if (provider) {
      const [vector] = await provider.embed([trimmed]);
      queryVector = vector ?? null;
    }
  } catch {
    queryVector = null;
  }

  const rows = await prisma.corpusChunk.findMany({
    where: { userId },
    take: 5000,
    orderBy: { updatedAt: "desc" },
  });
  const byId = new Map(rows.map((row) => [row.id, row]));

  const ranked = rankChunks(
    trimmed,
    queryVector,
    rows.map((row) => ({
      id: row.id,
      content: row.content,
      embedding: parseJson(row.embedding),
    })),
    limit,
  );

  return ranked.map((rank) => {
    const row = byId.get(rank.id)!;
    return {
      id: row.id,
      sourceType: row.sourceType,
      sourceId: row.sourceId,
      title: row.title,
      snippet: buildSnippet(row.content, trimmed),
      score: rank.score,
      vectorScore: rank.vectorScore,
      keywordScore: rank.keywordScore,
    };
  });
}
