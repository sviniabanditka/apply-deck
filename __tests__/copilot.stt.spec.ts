import {
  transcribeDeepgram,
  transcribeLocal,
  transcribeOpenai,
} from "@/lib/copilot/stt";

const score = () => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
};

describe("copilot.stt providers", () => {
  afterEach(score);

  it("posts a segment to a local whisper server", async () => {
    const fetchMock = vi.fn(async () => ({
      ok: true,
      text: async () => JSON.stringify({ text: " hello there " }),
    }));
    vi.stubGlobal("fetch", fetchMock);

    const blob = new Blob(["wav"], { type: "audio/wav" });
    const text = await transcribeLocal("http://127.0.0.1:8080/", blob, {
      language: "uk",
    });

    expect(text).toBe("hello there");
    const [url] = fetchMock.mock.calls[0] as unknown as [string];
    expect(url).toBe("http://127.0.0.1:8080/inference");
  });

  it("posts to OpenAI Whisper with the configured key", async () => {
    const fetchMock = vi.fn(async () => ({
      ok: true,
      text: async () => JSON.stringify({ text: "hi" }),
    }));
    vi.stubGlobal("fetch", fetchMock);

    const text = await transcribeOpenai(
      "sk-test",
      new Blob(["wav"]),
      {},
    );

    expect(text).toBe("hi");
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://api.openai.com/v1/audio/transcriptions");
    expect((init.headers as Record<string, string>).authorization).toBe(
      "Bearer sk-test",
    );
  });

  it("posts to Deepgram listen and reads the transcript", async () => {
    const fetchMock = vi.fn(async () => ({
      ok: true,
      text: async () =>
        JSON.stringify({
          results: { channels: [{ alternatives: [{ transcript: "deepgram says hi" }] }] },
        }),
    }));
    vi.stubGlobal("fetch", fetchMock);

    const text = await transcribeDeepgram("dg-key", Buffer.from("wav"), {
      language: "auto",
    });

    expect(text).toBe("deepgram says hi");
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toContain("api.deepgram.com/v1/listen");
    expect(url).toContain("detect_language=true");
    expect((init.headers as Record<string, string>).authorization).toBe(
      "Token dg-key",
    );
  });

  it("throws with the status on failure", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => ({ ok: false, status: 503, text: async () => "" })),
    );
    await expect(
      transcribeLocal("http://127.0.0.1:8080", new Blob(["x"])),
    ).rejects.toThrow(/503/);
  });
});
