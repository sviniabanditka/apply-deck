// Thin HTTP adapter over an OpenCode server (the API documented at
// /openapi.json). It lets the web app use the user's OpenCode subscription as
// the agent runtime instead of the app's own AI providers.
//
// Verified against OpenCode 2.2.5:
// - responses are enveloped as { data: ... }
// - a model is selected with { model: { id, providerID } }
// - the managed local service authenticates with HTTP Basic
//   ("opencode:<password>" from ~/.config/opencode/service.json)
import { readFileSync } from "fs";
import { homedir } from "os";
import { join } from "path";
import type { AgentRuntime, RuntimeModel } from "./types";

export interface OpencodeRuntimeOptions {
  baseUrl: string;
  token?: string;
  /** Working directory the session is created in. */
  directory?: string;
}

const trimSlash = (value: string) => value.replace(/\/+$/, "");

// The managed background service writes its registration here; when the app
// runs on the same machine and no token was stored, borrow its password
// instead of making the user copy it by hand.
export function discoverLocalServicePassword(): string | null {
  const configHome =
    process.env.XDG_CONFIG_HOME || join(homedir(), ".config");
  try {
    const raw = readFileSync(
      join(configHome, "opencode", "service.json"),
      "utf8",
    );
    const parsed = JSON.parse(raw);
    return typeof parsed?.password === "string" ? parsed.password : null;
  } catch {
    return null;
  }
}

function buildAuthHeader(options: OpencodeRuntimeOptions): string | null {
  if (options.token) {
    if (options.token.startsWith("basic:")) {
      const password = options.token.slice("basic:".length);
      return `Basic ${Buffer.from(`opencode:${password}`).toString("base64")}`;
    }
    return `Bearer ${options.token}`;
  }
  const discovered = discoverLocalServicePassword();
  if (discovered) {
    return `Basic ${Buffer.from(`opencode:${discovered}`).toString("base64")}`;
  }
  return null;
}

// Every response is enveloped as { data: ... }; some error/info payloads are not.
export function unwrapData<T>(payload: unknown): T {
  if (
    payload &&
    typeof payload === "object" &&
    "data" in (payload as Record<string, unknown>)
  ) {
    return (payload as Record<string, unknown>).data as T;
  }
  return payload as T;
}

async function request<T = any>(
  options: OpencodeRuntimeOptions,
  method: string,
  path: string,
  body?: unknown,
  signal?: AbortSignal,
): Promise<T> {
  const headers: Record<string, string> = { "content-type": "application/json" };
  const auth = buildAuthHeader(options);
  if (auth) headers.authorization = auth;

  const response = await fetch(`${trimSlash(options.baseUrl)}${path}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
    signal,
  });

  const text = await response.text().catch(() => "");
  if (!response.ok) {
    throw new Error(
      `OpenCode ${method} ${path} failed: ${response.status} ${text.slice(0, 300)}`,
    );
  }
  if (!text.trim()) return null as T;
  try {
    return JSON.parse(text) as T;
  } catch {
    return text as unknown as T;
  }
}

// The model catalog shape is not pinned down in the shell; accept the common
// envelopes and normalize to { id: "provider/modelID", name, provider }.
export function normalizeModels(payload: unknown): RuntimeModel[] {
  const data = unwrapData<any>(payload);
  const list: any[] = Array.isArray(data)
    ? data
    : (data?.items ?? data?.models ?? []);

  const models: RuntimeModel[] = [];
  for (const entry of list) {
    const rawId = entry?.modelID ?? entry?.id;
    if (!rawId) continue;
    const provider = entry?.providerID ?? entry?.provider?.id ?? entry?.provider ?? "";
    const id = String(rawId).includes("/") || !provider
      ? String(rawId)
      : `${provider}/${rawId}`;
    models.push({ id, name: entry?.name ?? String(rawId), provider });
  }
  return models;
}

// Splits "provider/modelID" into the {id, providerID} pair the session model
// endpoint expects. A bare id has no provider to send, so it is left to the
// server default instead of guessing one.
export function toModelRef(model?: string): { id: string; providerID: string } | null {
  if (!model || !model.includes("/")) return null;
  const slash = model.indexOf("/");
  return {
    providerID: model.slice(0, slash),
    id: model.slice(slash + 1),
  };
}

// Concatenates assistant text out of a session message list. Real OpenCode
// messages carry `type: "assistant"` and text under `content` parts.
export function extractAssistantText(payload: unknown): string {
  const data = unwrapData<any>(payload);
  const messages: any[] = Array.isArray(data)
    ? data
    : (data?.items ?? data?.messages ?? []);

  const texts: string[] = [];
  for (const message of messages) {
    const type = message?.type ?? message?.role;
    if (type && type !== "assistant") continue;
    const parts = message?.content ?? message?.parts ?? [];
    for (const part of Array.isArray(parts) ? parts : []) {
      if (typeof part === "string") texts.push(part);
      else if (part?.type === "text" && typeof part.text === "string") {
        texts.push(part.text);
      }
    }
  }
  return texts.join("\n").trim();
}

export const createOpencodeRuntime = (
  options: OpencodeRuntimeOptions,
): AgentRuntime => ({
  id: "opencode",

  async listModels() {
    const payload = await request(options, "GET", "/api/model");
    return normalizeModels(payload);
  },

  async run({ system, prompt, model, signal }) {
    const session = unwrapData<any>(
      await request(
        options,
        "POST",
        "/api/session",
        { location: { directory: options.directory ?? process.cwd() } },
        signal,
      ),
    );
    const sessionId = session?.id ?? session?.sessionID;
    if (!sessionId) throw new Error("OpenCode did not return a session id.");

    const modelRef = toModelRef(model);
    if (modelRef) {
      await request(
        options,
        "POST",
        `/api/session/${sessionId}/model`,
        { model: modelRef },
        signal,
      );
    }

    await request(
      options,
      "POST",
      `/api/session/${sessionId}/prompt`,
      { text: `${system}\n\n${prompt}` },
      signal,
    );
    await request(
      options,
      "POST",
      `/api/experimental/session/${sessionId}/wait`,
      {},
      signal,
    );

    const messages = await request(
      options,
      "GET",
      `/api/session/${sessionId}/message`,
      undefined,
      signal,
    );

    return { text: extractAssistantText(messages), model };
  },
});
