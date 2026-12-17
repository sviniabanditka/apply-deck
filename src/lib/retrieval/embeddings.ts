// Embeddings for the retrieval layer. Reuses the AI provider the user already
// configured: Ollama locally, or OpenAI. Anything else returns null and search
// degrades to keyword-only instead of failing.
import prisma from "@/lib/db";
import { resolveApiKey } from "@/lib/api-key-resolver";
import { defaultUserSettings } from "@/models/userSettings.model";

export interface EmbeddingProvider {
  id: string;
  model: string;
  embed(texts: string[], signal?: AbortSignal): Promise<number[][]>;
}

const trimSlash = (url: string): string => url.replace(/\/+$/, "");

const parseSettings = (raw: string | null | undefined): any => {
  try {
    return JSON.parse(raw || "{}");
  } catch {
    return {};
  }
};

export const ollamaEmbedModel = (): string =>
  process.env.OLLAMA_EMBED_MODEL || "nomic-embed-text";
export const openaiEmbedModel = (): string =>
  process.env.OPENAI_EMBED_MODEL || "text-embedding-3-small";

export async function ollamaEmbed(
  baseUrl: string,
  model: string,
  texts: string[],
  signal?: AbortSignal,
): Promise<number[][]> {
  const response = await fetch(`${trimSlash(baseUrl)}/api/embed`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ model, input: texts }),
    signal,
  });
  if (!response.ok) {
    throw new Error(`Ollama embeddings failed: ${response.status}`);
  }
  const data = await response.json();
  const embeddings = data?.embeddings ?? data?.data?.map((row: any) => row.embedding);
  if (!Array.isArray(embeddings) || embeddings.length !== texts.length) {
    throw new Error("Ollama returned no usable embeddings");
  }
  return embeddings;
}

export async function openaiEmbed(
  apiKey: string,
  model: string,
  texts: string[],
  signal?: AbortSignal,
): Promise<number[][]> {
  const response = await fetch("https://api.openai.com/v1/embeddings", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({ model, input: texts }),
    signal,
  });
  if (!response.ok) {
    throw new Error(`OpenAI embeddings failed: ${response.status}`);
  }
  const data = await response.json();
  const embeddings = (data?.data ?? [])
    .map((row: any) => row.embedding)
    .filter((row: unknown) => Array.isArray(row));
  if (embeddings.length !== texts.length) {
    throw new Error("OpenAI returned no usable embeddings");
  }
  return embeddings;
}

export async function getEmbeddingProvider(
  userId: string,
): Promise<EmbeddingProvider | null> {
  const row = await prisma.userSettings.findUnique({ where: { userId } });
  const ai = {
    ...defaultUserSettings.ai,
    ...(parseSettings(row?.settings).ai ?? {}),
  };

  if (ai.provider === "ollama") {
    const baseUrl =
      (await resolveApiKey(userId, "ollama")) || "http://127.0.0.1:11434";
    const model = ollamaEmbedModel();
    return {
      id: "ollama",
      model,
      embed: (texts, signal) => ollamaEmbed(baseUrl, model, texts, signal),
    };
  }

  if (ai.provider === "openai") {
    const apiKey = await resolveApiKey(userId, "openai");
    if (!apiKey) return null;
    const model = openaiEmbedModel();
    return {
      id: "openai",
      model,
      embed: (texts, signal) => openaiEmbed(apiKey, model, texts, signal),
    };
  }

  return null;
}
