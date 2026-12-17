import { chunkText, hashContent } from "@/lib/retrieval/chunk";

describe("retrieval.chunk", () => {
  it("returns nothing for empty text", () => {
    expect(chunkText("   \n\n ")).toEqual([]);
  });

  it("keeps a short text as one chunk", () => {
    expect(chunkText("Short text")).toEqual(["Short text"]);
  });

  it("splits long text on paragraph boundaries under the cap", () => {
    const paragraph = "word ".repeat(60).trim(); // ~300 chars
    const text = Array.from({ length: 6 }, () => paragraph).join("\n\n");

    const chunks = chunkText(text, { maxChars: 400, overlap: 40 });

    expect(chunks.length).toBeGreaterThan(1);
    for (const chunk of chunks) {
      expect(chunk.length).toBeLessThanOrEqual(400);
    }
    expect(chunks.join(" ")).toContain("word");
  });

  it("hard-splits a single oversized paragraph", () => {
    const chunks = chunkText("x".repeat(1000), { maxChars: 300, overlap: 0 });
    expect(chunks.length).toBe(4);
    expect(chunks.every((chunk) => chunk.length <= 300)).toBe(true);
  });

  it("normalizes whitespace and hashes stably", () => {
    expect(chunkText("a   b\r\n\r\n\r\nc")).toEqual(["a b\n\nc"]);
    expect(hashContent("abc")).toBe(hashContent("abc"));
    expect(hashContent("abc")).not.toBe(hashContent("abd"));
  });
});
