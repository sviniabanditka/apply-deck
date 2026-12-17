// Speech-to-text providers for the copilot. One interface, three engines:
//
// - "local": a whisper.cpp `whisper-server` (POST /inference) — private, no
//   audio leaves the machine.
// - "openai": the Whisper API with the key the user already configured.
// - "deepgram": the pre-recorded listen API with its own stored key — the
//   lowest-latency cloud option.
import { resolveApiKey } from "@/lib/api-key-resolver";
import {
  getSttConfig,
  getSttDeepgramKey,
} from "./settings";

export type SttProviderId = "local" | "openai" | "deepgram";

export interface TranscribeOptions {
  language?: string;
  signal?: AbortSignal;
}

const parseJson = async (response: Response): Promise<any> => {
  const text = await response.text();
  try {
    return JSON.parse(text);
  } catch {
    throw new Error(`STT provider returned a non-JSON response`);
  }
};

export async function transcribeLocal(
  localUrl: string,
  audio: Blob,
  options: TranscribeOptions = {},
): Promise<string> {
  const form = new FormData();
  form.append("file", audio, "segment.wav");
  form.append("response_format", "json");
  if (options.language) form.append("language", options.language);

  const response = await fetch(
    `${localUrl.replace(/\/+$/, "")}/inference`,
    { method: "POST", body: form, signal: options.signal },
  );
  if (!response.ok) {
    throw new Error(`Local STT failed: ${response.status}`);
  }
  const data = await parseJson(response);
  return typeof data?.text === "string" ? data.text.trim() : "";
}

export async function transcribeOpenai(
  apiKey: string,
  audio: Blob,
  options: TranscribeOptions = {},
): Promise<string> {
  const form = new FormData();
  form.append("file", audio, "segment.wav");
  form.append("model", "whisper-1");
  if (options.language) form.append("language", options.language);

  const response = await fetch(
    "https://api.openai.com/v1/audio/transcriptions",
    {
      method: "POST",
      headers: { authorization: `Bearer ${apiKey}` },
      body: form,
      signal: options.signal,
    },
  );
  if (!response.ok) {
    throw new Error(`OpenAI transcription failed: ${response.status}`);
  }
  const data = await parseJson(response);
  return typeof data?.text === "string" ? data.text.trim() : "";
}

export async function transcribeDeepgram(
  apiKey: string,
  audio: Buffer,
  options: TranscribeOptions = {},
): Promise<string> {
  const params = new URLSearchParams({
    model: "nova-2",
    smart_format: "true",
  });
  if (options.language && options.language !== "auto") {
    params.set("language", options.language);
  } else {
    params.set("detect_language", "true");
  }

  const response = await fetch(
    `https://api.deepgram.com/v1/listen?${params.toString()}`,
    {
      method: "POST",
      headers: {
        authorization: `Token ${apiKey}`,
        "content-type": "audio/wav",
      },
      body: new Uint8Array(audio),
      signal: options.signal,
    },
  );
  if (!response.ok) {
    throw new Error(`Deepgram transcription failed: ${response.status}`);
  }
  const data = await parseJson(response);
  const transcript =
    data?.results?.channels?.[0]?.alternatives?.[0]?.transcript;
  return typeof transcript === "string" ? transcript.trim() : "";
}

export async function transcribeSegment(
  userId: string,
  audio: Blob,
  options: TranscribeOptions = {},
): Promise<string> {
  const config = await getSttConfig(userId);

  if (config.provider === "local") {
    return transcribeLocal(config.localUrl, audio, options);
  }

  if (config.provider === "openai") {
    const apiKey = await resolveApiKey(userId, "openai");
    if (!apiKey) {
      throw new Error("OpenAI key is not configured in Settings > AI Settings.");
    }
    return transcribeOpenai(apiKey, audio, options);
  }

  const apiKey = await getSttDeepgramKey(userId);
  if (!apiKey) {
    throw new Error("No Deepgram key set in the copilot STT settings.");
  }
  const buffer = Buffer.from(await audio.arrayBuffer());
  return transcribeDeepgram(apiKey, buffer, options);
}
