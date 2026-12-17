import {
  buildToolsPrompt,
  createOpencodeLanguageModel,
  extractFunctionTools,
  flattenSdkPrompt,
  parseToolCallsFromText,
} from "@/lib/ai/opencode-model";

const TOOLS = [
  {
    type: "function",
    name: "fetch_job_url",
    description: "Open a job page",
    inputSchema: { type: "object", properties: { url: { type: "string" } } },
  },
  {
    type: "function",
    name: "add_job",
    description: "Add a job",
    inputSchema: { type: "object", properties: { company: { type: "string" } } },
  },
];

describe("opencode adapter tool calling", () => {
  it("extracts function tools and builds a tools prompt", () => {
    expect(extractFunctionTools(TOOLS).map((t) => t.name)).toEqual([
      "fetch_job_url",
      "add_job",
    ]);
    const prompt = buildToolsPrompt(TOOLS);
    expect(prompt).toContain("fetch_job_url");
    expect(prompt).toContain("add_job");
    expect(prompt).toContain('"tool":"<tool_name>"');
    expect(buildToolsPrompt([])).toBe("");
  });

  it("serializes tool calls and results in the prompt", () => {
    const { prompt } = flattenSdkPrompt([
      { role: "user", content: [{ type: "text", text: "add this link" }] },
      {
        role: "assistant",
        content: [
          {
            type: "tool-call",
            toolCallId: "c1",
            toolName: "fetch_job_url",
            input: '{"url":"https://x.test"}',
          },
        ],
      },
      {
        role: "tool",
        content: [
          {
            type: "tool-result",
            toolCallId: "c1",
            toolName: "fetch_job_url",
            output: { type: "json", value: { title: "PHP role" } },
          },
        ],
      },
    ]);
    expect(prompt).toContain("fetch_job_url");
    expect(prompt).toContain("tool result");
    expect(prompt).toContain("PHP role");
  });

  it("parses a single tool call from bare JSON or a fence", () => {
    expect(
      parseToolCallsFromText('{"tool":"fetch_job_url","input":{"url":"https://x"}}', [
        "fetch_job_url",
      ]),
    ).toEqual([{ toolName: "fetch_job_url", input: { url: "https://x" } }]);

    expect(
      parseToolCallsFromText(
        'I will open it:\n```json\n{"tool":"fetch_job_url","input":{"url":"https://x"}}\n```',
        ["fetch_job_url"],
      ),
    ).toHaveLength(1);
  });

  it("parses multi-call envelopes and OpenAI-style arguments", () => {
    expect(
      parseToolCallsFromText(
        '{"tool_calls":[{"name":"fetch_job_url","arguments":"{\\"url\\":\\"https://a\\"}"},{"tool":"add_job","input":{"company":"Acme"}}]}',
        ["fetch_job_url", "add_job"],
      ),
    ).toEqual([
      { toolName: "fetch_job_url", input: { url: "https://a" } },
      { toolName: "add_job", input: { company: "Acme" } },
    ]);
  });

  it("ignores unknown tools and plain prose", () => {
    expect(
      parseToolCallsFromText('{"tool":"delete_everything","input":{}}', [
        "fetch_job_url",
      ]),
    ).toEqual([]);
    expect(parseToolCallsFromText("I cannot open links.", ["fetch_job_url"])).toEqual([]);
    expect(
      parseToolCallsFromText('Here is a JSON snippet: {"a":1}', ["fetch_job_url"]),
    ).toEqual([]);
  });

  it("emits tool-call stream parts and finishReason tool-calls", async () => {
    const run = vi.fn().mockResolvedValue({
      text: '{"tool":"fetch_job_url","input":{"url":"https://x.test/job"}}',
    });
    const model: any = createOpencodeLanguageModel({ run } as any, "m");
    const { stream } = await model.doStream({
      prompt: [{ role: "user", content: [{ type: "text", text: "go" }] }],
      tools: TOOLS,
    });
    const reader = stream.getReader();
    const parts: any[] = [];
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      parts.push(value);
    }
    expect(parts.map((p) => p.type)).toEqual([
      "stream-start",
      "tool-input-start",
      "tool-input-delta",
      "tool-input-end",
      "tool-call",
      "finish",
    ]);
    expect(parts[4]).toMatchObject({
      toolName: "fetch_job_url",
      input: '{"url":"https://x.test/job"}',
    });
    expect(parts[5].finishReason).toBe("tool-calls");

    // The runtime call carried the injected tools prompt.
    const call = run.mock.calls[0][0];
    expect(call.system).toContain("fetch_job_url");
    expect(call.system).toContain("Tool calling");
  });
});
