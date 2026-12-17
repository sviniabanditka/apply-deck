import {
  createOpencodeRuntime,
  extractAssistantText,
  normalizeModels,
} from "@/lib/agent/runtime/opencode";

describe("opencode runtime", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("normalizes the real OpenCode model catalog envelope", () => {
    expect(
      normalizeModels({
        location: { directory: "/x" },
        data: [
          { id: "claude-x", modelID: "claude-x", providerID: "anthropic", name: "Claude X" },
          { id: "already/slashed", modelID: "already/slashed", providerID: "p" },
          { name: "no id" },
        ],
      }),
    ).toEqual([
      { id: "anthropic/claude-x", name: "Claude X", provider: "anthropic" },
      { id: "already/slashed", name: "already/slashed", provider: "p" },
    ]);
  });

  it("normalizes an enveloped model list and keeps ids that already have a slash", () => {
    expect(
      normalizeModels({
        items: [{ id: "openai/gpt-x" }, { name: "no id" }],
      }),
    ).toEqual([{ id: "openai/gpt-x", name: "openai/gpt-x", provider: "" }]);
  });

  it("joins assistant text parts and skips user/idle messages", () => {
    const text = extractAssistantText({
      data: [
        { type: "idle", outcome: "succeeded" },
        { type: "user", text: "hi" },
        {
          type: "assistant",
          content: [
            { type: "text", text: "first" },
            { type: "tool", tool: "x" },
            { type: "text", text: "second" },
          ],
        },
      ],
    });
    expect(text).toBe("first\nsecond");
  });

  it("runs a session against the server and returns the assistant text", async () => {
    const responses = [
      { data: { id: "ses_1" } }, // create session
      "", // set model (empty body)
      { data: { id: "msg_1" } }, // prompt
      "", // wait
      {
        data: [
          { type: "idle" },
          { type: "assistant", content: [{ type: "text", text: "the answer" }] },
        ],
      },
    ];
    const fetchMock = vi.fn(async () => {
      const body = responses.shift();
      return {
        ok: true,
        status: 200,
        json: async () => body,
        text: async () => (typeof body === "string" ? body : JSON.stringify(body)),
      } as unknown as Response;
    });
    vi.stubGlobal("fetch", fetchMock);

    const runtime = createOpencodeRuntime({
      baseUrl: "http://localhost:4096/",
      token: "secret",
      directory: "/workspace",
    });
    const result = await runtime.run({
      system: "be terse",
      prompt: "do it",
      model: "anthropic/claude-x",
    });

    expect(result.text).toBe("the answer");
    expect(fetchMock).toHaveBeenCalledTimes(5);

    const [url, init] = fetchMock.mock.calls[1] as unknown as [string, RequestInit];
    expect(url).toBe("http://localhost:4096/api/session/ses_1/model");
    expect(JSON.parse(String(init.body))).toEqual({
      model: { providerID: "anthropic", id: "claude-x" },
    });

    const promptCall = fetchMock.mock.calls[2] as unknown as [string, RequestInit];
    expect(promptCall[0]).toBe(
      "http://localhost:4096/api/session/ses_1/prompt",
    );
    expect(JSON.parse(String(promptCall[1].body))).toEqual({
      text: "be terse\n\ndo it",
    });
  });

  it("surfaces a server error with the endpoint in the message", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => ({
        ok: false,
        status: 401,
        text: async () => "unauthorized",
        json: async () => ({}),
      })),
    );

    const runtime = createOpencodeRuntime({ baseUrl: "http://localhost:4096" });
    await expect(
      runtime.run({ system: "s", prompt: "p" }),
    ).rejects.toThrow(/POST \/api\/session failed: 401/);
  });
});
