import {
  getEmbeddingProvider,
  ollamaEmbed,
  openaiEmbed,
} from "@/lib/retrieval/embeddings";
import { resolveApiKey } from "@/lib/api-key-resolver";
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

vi.mock("@prisma/client", () => {
  const mPrismaClient = { userSettings: { findUnique: vi.fn() } };
  return { PrismaClient: vi.fn(function () { return mPrismaClient; }) };
});
vi.mock("@/lib/api-key-resolver", () => ({ resolveApiKey: vi.fn() }));

describe("retrieval.embeddings", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("posts to Ollama's embed endpoint", async () => {
    const fetchMock = vi.fn(async () => ({
      ok: true,
      json: async () => ({ embeddings: [[0.1, 0.2]] }),
    }));
    vi.stubGlobal("fetch", fetchMock);

    const vectors = await ollamaEmbed("http://localhost:11434/", "nomic", ["a"]);

    expect(vectors).toEqual([[0.1, 0.2]]);
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("http://localhost:11434/api/embed");
    expect(JSON.parse(String(init.body))).toEqual({ model: "nomic", input: ["a"] });
  });

  it("posts to OpenAI's embeddings endpoint with the key", async () => {
    const fetchMock = vi.fn(async () => ({
      ok: true,
      json: async () => ({ data: [{ embedding: [1, 2] }] }),
    }));
    vi.stubGlobal("fetch", fetchMock);

    const vectors = await openaiEmbed("sk-test", "text-embedding-3-small", ["a"]);

    expect(vectors).toEqual([[1, 2]]);
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://api.openai.com/v1/embeddings");
    expect((init.headers as Record<string, string>).authorization).toBe(
      "Bearer sk-test",
    );
  });

  it("throws on a non-ok response", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => ({ ok: false, status: 500 })));
    await expect(ollamaEmbed("http://x", "m", ["a"])).rejects.toThrow(/500/);
  });

  describe("getEmbeddingProvider", () => {
    it("resolves an Ollama provider from the user's AI settings", async () => {
      (prisma.userSettings.findUnique as any).mockResolvedValue({
        settings: JSON.stringify({ ai: { provider: "ollama", model: "x" } }),
      });
      (resolveApiKey as any).mockResolvedValue("http://localhost:11434");

      const provider = await getEmbeddingProvider("user-id");
      expect(provider?.id).toBe("ollama");
      expect(provider?.model).toBe("nomic-embed-text");
    });

    it("returns null for OpenAI without a key", async () => {
      (prisma.userSettings.findUnique as any).mockResolvedValue({
        settings: JSON.stringify({ ai: { provider: "openai", model: "gpt" } }),
      });
      (resolveApiKey as any).mockResolvedValue(undefined);

      expect(await getEmbeddingProvider("user-id")).toBeNull();
    });

    it("returns null for providers with no embedding support", async () => {
      (prisma.userSettings.findUnique as any).mockResolvedValue({
        settings: JSON.stringify({ ai: { provider: "deepseek", model: "x" } }),
      });
      expect(await getEmbeddingProvider("user-id")).toBeNull();
    });
  });
});
