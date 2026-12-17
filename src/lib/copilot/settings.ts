import prisma from "@/lib/db";
import { decrypt, encrypt, getLast4 } from "@/lib/encryption";
import type { SttProviderId } from "./stt";

// STT settings ride along in UserSettings.settings.agent next to the runtime
// settings. The Deepgram key is encrypted like API keys and never leaves the
// server; the client sees only hasKey + last4.
export interface SttConfig {
  provider: SttProviderId;
  /** whisper-server base URL for the local provider. */
  localUrl: string;
  /** "auto" | ISO language code ("en", "uk", ...). */
  language: string;
}

export interface SttConfigView extends SttConfig {
  hasDeepgramKey: boolean;
  deepgramKeyLast4?: string;
}

export const defaultSttConfig: SttConfig = {
  provider: "local",
  // In compose this points at the bundled whisper service; locally it is the
  // whisper.cpp server on the default port.
  localUrl: process.env.WHISPER_SERVER_URL || "http://127.0.0.1:8080",
  language: "auto",
};

interface StoredStt extends SttConfig {
  deepgramKey?: string;
  deepgramKeyIv?: string;
  deepgramKeyLast4?: string;
}

const parseJson = (value: string | null | undefined): Record<string, any> => {
  try {
    const parsed = JSON.parse(value || "{}");
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
};

const readStored = async (userId: string): Promise<StoredStt> => {
  const row = await prisma.userSettings.findUnique({ where: { userId } });
  const agent = parseJson(row?.settings).agent ?? {};
  const stt = (agent.stt ?? {}) as Partial<StoredStt>;
  return {
    provider: stt.provider === "openai" || stt.provider === "deepgram" ? stt.provider : "local",
    localUrl: stt.localUrl || defaultSttConfig.localUrl,
    language: stt.language || defaultSttConfig.language,
    deepgramKey: stt.deepgramKey,
    deepgramKeyIv: stt.deepgramKeyIv,
    deepgramKeyLast4: stt.deepgramKeyLast4,
  };
};

export const getSttConfig = async (userId: string): Promise<SttConfig> => {
  const stored = await readStored(userId);
  return {
    provider: stored.provider,
    localUrl: stored.localUrl,
    language: stored.language,
  };
};

export const getSttConfigView = async (
  userId: string,
): Promise<SttConfigView> => {
  const stored = await readStored(userId);
  return {
    provider: stored.provider,
    localUrl: stored.localUrl,
    language: stored.language,
    hasDeepgramKey: Boolean(stored.deepgramKey),
    deepgramKeyLast4: stored.deepgramKeyLast4,
  };
};

export const getSttDeepgramKey = async (
  userId: string,
): Promise<string | undefined> => {
  const stored = await readStored(userId);
  if (!stored.deepgramKey) return undefined;
  if (!stored.deepgramKeyIv) return stored.deepgramKey;
  try {
    return decrypt(stored.deepgramKey, stored.deepgramKeyIv);
  } catch {
    return undefined;
  }
};

export const saveSttConfig = async (
  userId: string,
  input: SttConfig & { deepgramKey?: string },
): Promise<SttConfigView> => {
  const row = await prisma.userSettings.findUnique({ where: { userId } });
  const current = parseJson(row?.settings);
  const previous: StoredStt = await readStored(userId);

  const stored: StoredStt = {
    provider: input.provider,
    localUrl: input.localUrl,
    language: input.language,
    deepgramKey: previous.deepgramKey,
    deepgramKeyIv: previous.deepgramKeyIv,
    deepgramKeyLast4: previous.deepgramKeyLast4,
  };

  if (input.deepgramKey) {
    const { encrypted, iv } = encrypt(input.deepgramKey);
    stored.deepgramKey = encrypted;
    stored.deepgramKeyIv = iv;
    stored.deepgramKeyLast4 = getLast4(input.deepgramKey);
  }

  // Preserve the runtime settings already stored under `agent`.
  const agent = { ...(current.agent ?? {}), stt: stored };
  const settings = { ...current, agent };
  await prisma.userSettings.upsert({
    where: { userId },
    update: { settings: JSON.stringify(settings) },
    create: { userId, settings: JSON.stringify(settings) },
  });

  return getSttConfigView(userId);
};
