import { extractJsonObject } from "@/lib/workflows/parse";

describe("workflows.parse", () => {
  it("parses a bare JSON object", () => {
    expect(extractJsonObject('{"score": 80}')).toEqual({ score: 80 });
  });

  it("parses a fenced JSON block", () => {
    const text = 'Here you go:\n```json\n{"score": 61, "gaps": ["Go"]}\n```\nThanks';
    expect(extractJsonObject(text)).toEqual({ score: 61, gaps: ["Go"] });
  });

  it("takes the outermost braces and ignores surrounding prose", () => {
    expect(
      extractJsonObject('Result: {"summary": "ok", "nested": {"a": 1}} -- end'),
    ).toEqual({ summary: "ok", nested: { a: 1 } });
  });

  it("throws when there is no object", () => {
    expect(() => extractJsonObject("no json here")).toThrow(/JSON object/);
  });
});
