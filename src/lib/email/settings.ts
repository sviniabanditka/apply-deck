import prisma from "@/lib/db";
import { decrypt, encrypt, getLast4 } from "@/lib/encryption";
import type {
  EmailSettingsView,
  FetchedEmail,
} from "@/models/email.model";
import { summarizeRawEmail } from "./parse";
import "server-only";

// IMAP credentials (a Gmail app password, or any IMAP account) live in the
// ApiKey table under provider "imap", encrypted like API keys. The client only
// ever sees hasPassword + last4.
export interface StoredEmailSettings {
  host: string;
  port: number;
  secure: boolean;
  user: string;
  mailbox: string;
  daysBack: number;
  maxMessages: number;
}

interface StoredRecord extends StoredEmailSettings {
  password: string;
}

const PROVIDER = "imap";

const parseJson = (value: string): any => {
  try {
    return JSON.parse(value || "{}");
  } catch {
    return {};
  }
};

const readRecord = async (userId: string): Promise<StoredRecord | null> => {
  const row = await prisma.apiKey.findUnique({
    where: { userId_provider: { userId, provider: PROVIDER } },
  });
  if (!row) return null;
  const data = parseJson(row.iv ? decrypt(row.encryptedKey, row.iv) : row.encryptedKey);
  if (!data.user || !data.host) return null;
  return data as StoredRecord;
};

export const getStoredEmailSettings = readRecord;

export const getEmailSettingsView = async (
  userId: string,
): Promise<EmailSettingsView> => {
  const record = await readRecord(userId);
  if (!record) {
    return {
      configured: false,
      host: "imap.gmail.com",
      port: 993,
      secure: true,
      user: "",
      mailbox: "INBOX",
      daysBack: 30,
      maxMessages: 30,
      hasPassword: false,
    };
  }
  return {
    configured: true,
    host: record.host,
    port: record.port,
    secure: record.secure,
    user: record.user,
    mailbox: record.mailbox,
    daysBack: record.daysBack,
    maxMessages: record.maxMessages,
    hasPassword: Boolean(record.password),
    passwordLast4: record.password ? getLast4(record.password) : undefined,
  };
};

export const saveStoredEmailSettings = async (
  userId: string,
  input: StoredEmailSettings & { password?: string },
): Promise<EmailSettingsView> => {
  const existing = await readRecord(userId);
  const record: StoredRecord = {
    host: input.host,
    port: input.port,
    secure: input.secure,
    user: input.user,
    mailbox: input.mailbox,
    daysBack: input.daysBack,
    maxMessages: input.maxMessages,
    password: input.password || existing?.password || "",
  };

  const { encrypted, iv } = encrypt(JSON.stringify(record));
  await prisma.apiKey.upsert({
    where: { userId_provider: { userId, provider: PROVIDER } },
    update: { encryptedKey: encrypted, iv, last4: getLast4(record.password) },
    create: {
      userId,
      provider: PROVIDER,
      encryptedKey: encrypted,
      iv,
      last4: getLast4(record.password),
      label: "IMAP mailbox",
    },
  });

  return getEmailSettingsView(userId);
};

export const deleteStoredEmailSettings = async (userId: string): Promise<void> => {
  await prisma.apiKey.deleteMany({
    where: { userId, provider: PROVIDER },
  });
};

// Recent messages from the mailbox, newest first. NETWORK: only call from the
// scan action.
export const fetchRecentEmails = async (
  record: StoredRecord,
): Promise<FetchedEmail[]> => {
  const { ImapFlow } = await import("imapflow");
  const client = new ImapFlow({
    host: record.host,
    port: record.port,
    secure: record.secure,
    auth: { user: record.user, pass: record.password },
    logger: false,
  });

  await client.connect();
  try {
    const lock = await client.getMailboxLock(record.mailbox || "INBOX");
    try {
      const since = new Date(
        Date.now() - record.daysBack * 24 * 60 * 60 * 1000,
      );
      const searchResult = await client.search({ since }, { uid: true });
      const uids = Array.isArray(searchResult) ? searchResult : [];
      const recent = [...uids]
        .sort((a, b) => b - a)
        .slice(0, record.maxMessages);

      const emails: FetchedEmail[] = [];
      for (const uid of recent) {
        const message: any = await client.fetchOne(uid, {
          envelope: true,
          source: true,
        });
        const source = message?.source
          ? message.source.toString("utf8")
          : "";
        if (!source) continue;
        const summary = summarizeRawEmail(source);
        emails.push({ uid, ...summary });
      }
      return emails;
    } finally {
      lock.release();
    }
  } finally {
    await client.logout().catch(() => undefined);
  }
};
