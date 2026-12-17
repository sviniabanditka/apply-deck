import {
  createOpencodeLanguageModel,
  flattenSdkPrompt,
} from "@/lib/ai/opencode-model";
import { PROVIDER_REGISTRY } from "@/lib/ai/provider-registry";

describe("opencode language model adapter", () => {
  it("flattens SDK messages into system + prompt", () => {
    const flattened = flattenSdkPrompt([
      { role: "system", content: [{ type: "text", text: "Be terse" }] },
      {
        role: "user",
        content: [
          { type: "text", text: "Hello" },
          { type: "text", text: "World" },
        ],
      },
    ]);
    expect(flattened.system).toBe("Be terse");
    expect(flattened.prompt).toContain("Hello");
    expect(flattened.prompt).toContain("World");
  });

  it("doGenerate delegates to the runtime", async () => {
    const run = vi.fn().mockResolvedValue({ text: "the answer" });
    const model: any = createOpencodeLanguageModel(
      { run } as any,
      "opencode-go/muse-ember-1.1-free",
    );

    const result = await model.doGenerate({
      prompt: [{ role: "user", content: [{ type: "text", text: "hi" }] }],
    });

    expect(result.content).toEqual([{ type: "text", text: "the answer" }]);
    expect(run).toHaveBeenCalledWith(
      expect.objectContaining({ model: "opencode-go/muse-ember-1.1-free" }),
    );
  });

  it("doStream emits the text as one delta", async () => {
    const model: any = createOpencodeLanguageModel(
      { run: vi.fn().mockResolvedValue({ text: "streamed" }) } as any,
      "m",
    );
    const { stream } = await model.doStream({
      prompt: [{ role: "user", content: "hi" }],
    });

    const reader = stream.getReader();
    const parts: any[] = [];
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      parts.push(value);
    }

    expect(parts.map((part) => part.type)).toEqual([
      "stream-start",
      "text-start",
      "text-delta",
      "text-end",
      "finish",
    ]);
    expect(parts[2].delta).toBe("streamed");
  });
});

describe("opencode provider registry", () => {
  it("parses the real server model catalog", () => {
    const parse = PROVIDER_REGISTRY.opencode.parseModelsResponse!;
    expect(
      parse({
        data: [
          { id: "flint-v1.1-free", modelID: "flint-v1.1-free", providerID: "opencode" },
          { id: "x", modelID: "already/slashed", providerID: "p" },
        ],
      }),
    ).toEqual(["already/slashed", "opencode/flint-v1.1-free"]);
  });
});
