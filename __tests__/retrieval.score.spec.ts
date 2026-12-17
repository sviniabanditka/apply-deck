import {
  buildSnippet,
  cosineSimilarity,
  keywordCoverage,
  normalizeCosine,
  rankChunks,
} from "@/lib/retrieval/score";

describe("retrieval.score", () => {
  it("computes cosine similarity", () => {
    expect(cosineSimilarity([1, 0], [1, 0])).toBeCloseTo(1);
    expect(cosineSimilarity([1, 0], [0, 1])).toBeCloseTo(0);
    expect(cosineSimilarity([1, 2], [1])).toBe(0);
    expect(cosineSimilarity([], [])).toBe(0);
    expect(cosineSimilarity([0, 0], [1, 1])).toBe(0);
  });

  it("maps cosine into [0, 1]", () => {
    expect(normalizeCosine(1)).toBe(1);
    expect(normalizeCosine(0)).toBe(0.5);
    expect(normalizeCosine(-1)).toBe(0);
  });

  it("measures keyword coverage", () => {
    expect(keywordCoverage(["php", "redis"], "PHP and Laravel")).toBe(0.5);
    expect(keywordCoverage([], "anything")).toBe(0);
  });

  it("ranks hybrid when embeddings exist", () => {
    const ranked = rankChunks("PHP Laravel", [1, 0], [
      { id: "a", content: "Laravel engineer", embedding: [1, 0] },
      { id: "b", content: "Laravel engineer", embedding: [0, 1] },
      { id: "c", content: "Laravel here", embedding: null },
    ]);

    expect(ranked[0].id).toBe("a");
    expect(ranked[0].vectorScore).not.toBeNull();
    expect(ranked.find((row) => row.id === "b")!.vectorScore).not.toBeNull();
    expect(ranked.find((row) => row.id === "c")!.vectorScore).toBeNull();
  });

  it("falls back to keyword-only without a query vector", () => {
    const ranked = rankChunks("PHP Redis", null, [
      { id: "a", content: "PHP and MySQL" },
      { id: "b", content: "PHP and Redis" },
    ]);
    expect(ranked[0].id).toBe("b");
    expect(ranked[0].vectorScore).toBeNull();
    expect(ranked[0].keywordScore).toBe(1);
  });

  it("drops zero-score chunks and honors the limit", () => {
    const ranked = rankChunks("zzz", null, [
      { id: "a", content: "nothing" },
      { id: "b", content: "zzz" },
    ], 1);
    expect(ranked).toHaveLength(1);
    expect(ranked[0].id).toBe("b");
  });

  it("builds a snippet around the first term", () => {
    const content = `${"filler ".repeat(40)}the redis part is here ${"tail ".repeat(40)}`;
    const snippet = buildSnippet(content, "redis", 120);
    expect(snippet).toContain("redis");
    expect(snippet.length).toBeLessThanOrEqual(122);
  });

  it("falls back to the head when no term matches", () => {
    expect(buildSnippet("abcdef", "zzz", 3)).toBe("abc…");
  });
});
