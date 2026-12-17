import prisma from "@/lib/db";
import { decrypt, encrypt, getLast4 } from "@/lib/encryption";
import {
  AgentRuntimeSettings,
  AgentRuntimeSettingsView,
  defaultAgentRuntimeSettings,
} from "@/models/workflow.model";

// The agent settings live under an extra `agent` key in UserSettings.settings.
// The OpenCode token is encrypted with the same scheme as API keys and never
// leaves the server: the client only sees hasToken + last4.
//
// Kept separate from ./index (which builds runtimes) so the AI provider
// registry can resolve OpenCode options without an import cycle through the
// built-in runtime.
export interface StoredAgentSettings extends AgentRuntimeSettings {
  opencodeToken?: string;
  opencodeTokenIv?: string;
  opencodeTokenLast4?: string;
}

const parseJson = (value: string): Record<string, any> => {
  try {
    const parsed = JSON.parse(value || "{}");
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
};

export const readStoredAgentSettings = async (
  userId: string,
): Promise<StoredAgentSettings> => {
  const row = await prisma.userSettings.findUnique({ where: { userId } });
  if (!row) return { ...defaultAgentRuntimeSettings };
  const settings = parseJson(row.settings);
  return { ...defaultAgentRuntimeSettings, ...(settings.agent ?? {}) };
};

export const getAgentRuntimeSettings = async (
  userId: string,
): Promise<AgentRuntimeSettingsView> => {
  const stored = await readStoredAgentSettings(userId);
  return {
    runtime: stored.runtime,
    opencodeBaseUrl: await resolveOpencodeBaseUrl(userId),
    opencodeModel: stored.opencodeModel,
    copilotRuntime: stored.copilotRuntime ?? "",
    copilotModel: stored.copilotModel ?? "",
    hasOpencodeToken: Boolean(stored.opencodeToken),
    opencodeTokenLast4: stored.opencodeTokenLast4,
  };
};

// The server URL saved as the "opencode" API-key entry (API Keys settings,
// like Ollama's base URL). Explicit row only — no env/default fallbacks here.
export const readOpencodeUrlOverride = async (
  userId: string,
): Promise<string | undefined> => {
  const row = await prisma.apiKey.findUnique({
    where: { userId_provider: { userId, provider: "opencode" } },
  });
  if (!row) return undefined;
  const value = row.iv ? decrypt(row.encryptedKey, row.iv) : row.encryptedKey;
  return value?.trim() ? value.trim() : undefined;
};

export const getOpencodeToken = async (
  userId: string,
): Promise<string | undefined> => {
  const stored = await readStoredAgentSettings(userId);
  if (stored.opencodeToken) {
    if (!stored.opencodeTokenIv) return stored.opencodeToken;
    try {
      return decrypt(stored.opencodeToken, stored.opencodeTokenIv);
    } catch {
      return undefined;
    }
  }
  // Compose deployments set one shared password for the app and the OpenCode
  // server; the adapter understands the "basic:" prefix.
  if (process.env.OPENCODE_PASSWORD) {
    return `basic:${process.env.OPENCODE_PASSWORD}`;
  }
  return undefined;
};

// Server URL resolution for the OpenCode runtime, in priority order:
// the deployment env var (compose sets it to the sibling service — a stale
// localhost URL saved from a previous non-Docker setup must not shadow it),
// the saved API-key URL, a non-default agent-settings URL, env fallback,
// then the default local port.
export const resolveOpencodeBaseUrl = async (
  userId: string,
): Promise<string> => {
  if (process.env.OPENCODE_BASE_URL) return process.env.OPENCODE_BASE_URL;

  const urlOverride = await readOpencodeUrlOverride(userId);
  if (urlOverride) return urlOverride;

  const stored = await readStoredAgentSettings(userId);
  if (stored.opencodeBaseUrl && stored.opencodeBaseUrl !== "http://127.0.0.1:4096") {
    return stored.opencodeBaseUrl;
  }
  return stored.opencodeBaseUrl || "http://127.0.0.1:4096";
};

export const resolveOpencodeOptions = async (
  userId: string,
): Promise<{ baseUrl: string; token?: string }> => ({
  baseUrl: await resolveOpencodeBaseUrl(userId),
  token: await getOpencodeToken(userId),
});

export const saveAgentRuntimeSettings = async (
  userId: string,
  input: AgentRuntimeSettings & { opencodeToken?: string },
): Promise<AgentRuntimeSettingsView> => {
  const row = await prisma.userSettings.findUnique({ where: { userId } });
  const current = row ? parseJson(row.settings) : {};
  const stored: StoredAgentSettings = {
    ...defaultAgentRuntimeSettings,
    ...(current.agent ?? {}),
    runtime: input.runtime,
    opencodeBaseUrl: input.opencodeBaseUrl,
    opencodeModel: input.opencodeModel,
    copilotRuntime: input.copilotRuntime ?? current.agent?.copilotRuntime ?? "",
    copilotModel: input.copilotModel ?? current.agent?.copilotModel ?? "",
  };

  if (input.opencodeToken) {
    const { encrypted, iv } = encrypt(input.opencodeToken);
    stored.opencodeToken = encrypted;
    stored.opencodeTokenIv = iv;
    stored.opencodeTokenLast4 = getLast4(input.opencodeToken);
  }

  const settings = { ...current, agent: stored };
  await prisma.userSettings.upsert({
    where: { userId },
    update: { settings: JSON.stringify(settings) },
    create: { userId, settings: JSON.stringify(settings) },
  });

  return getAgentRuntimeSettings(userId);
};

// The interview-only model override. Saving it never touches the workflow
// runtime fields, and saving workflow settings never touches these.
export const saveCopilotModelSettings = async (
  userId: string,
  input: { copilotRuntime: "" | "builtin" | "opencode"; copilotModel: string },
): Promise<AgentRuntimeSettingsView> => {
  const row = await prisma.userSettings.findUnique({ where: { userId } });
  const current = row ? parseJson(row.settings) : {};
  const settings = {
    ...current,
    agent: {
      ...(current.agent ?? {}),
      copilotRuntime: input.copilotRuntime,
      copilotModel: input.copilotModel,
    },
  };
  await prisma.userSettings.upsert({
    where: { userId },
    update: { settings: JSON.stringify(settings) },
    create: { userId, settings: JSON.stringify(settings) },
  });
  return getAgentRuntimeSettings(userId);
};
