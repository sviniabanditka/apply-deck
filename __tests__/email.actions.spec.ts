import {
  deleteEmailSettings,
  saveEmailSettings,
  scanEmailSignals,
} from "@/actions/email.actions";
import {
  deleteStoredEmailSettings,
  fetchRecentEmails,
  getEmailSettingsView,
  getStoredEmailSettings,
  saveStoredEmailSettings,
} from "@/lib/email/settings";
import { analyzeSignalForUser } from "@/lib/signals/analyze";
import { getCurrentUser } from "@/utils/user.utils";
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

vi.mock("@prisma/client", () => {
  const mPrismaClient = { job: { findMany: vi.fn() } };
  return { PrismaClient: vi.fn(function () { return mPrismaClient; }) };
});

vi.mock("@/utils/user.utils", () => ({ getCurrentUser: vi.fn() }));
vi.mock("@/lib/email/settings", () => ({
  getStoredEmailSettings: vi.fn(),
  getEmailSettingsView: vi.fn(),
  saveStoredEmailSettings: vi.fn(),
  deleteStoredEmailSettings: vi.fn(),
  fetchRecentEmails: vi.fn(),
}));
vi.mock("@/lib/signals/analyze", () => ({ analyzeSignalForUser: vi.fn() }));

const settings = {
  host: "imap.gmail.com",
  port: 993,
  secure: true,
  user: "me@gmail.com",
  password: "secret",
  mailbox: "INBOX",
  daysBack: 30,
  maxMessages: 30,
};

describe("email.actions", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    (getCurrentUser as any).mockResolvedValue({ id: "user-id" });
  });

  it("saves settings through the encrypted store", async () => {
    (saveStoredEmailSettings as any).mockResolvedValue({
      configured: true,
      ...settings,
      password: undefined,
      hasPassword: true,
    });

    const result = await saveEmailSettings({
      host: "imap.gmail.com",
      port: 993,
      secure: true,
      user: "me@gmail.com",
      password: "app-pass",
      mailbox: "INBOX",
      daysBack: 30,
      maxMessages: 30,
    });

    expect(result.success).toBe(true);
    expect(saveStoredEmailSettings).toHaveBeenCalledWith(
      "user-id",
      expect.objectContaining({ user: "me@gmail.com", password: "app-pass" }),
    );
  });

  it("deletes the stored mailbox", async () => {
    (deleteStoredEmailSettings as any).mockResolvedValue(undefined);
    const result = await deleteEmailSettings();
    expect(result.success).toBe(true);
    expect(deleteStoredEmailSettings).toHaveBeenCalledWith("user-id");
  });

  it("refuses to scan without a mailbox password", async () => {
    (getStoredEmailSettings as any).mockResolvedValue({ ...settings, password: "" });
    const result = await scanEmailSignals();
    expect(result.success).toBe(false);
    expect(fetchRecentEmails).not.toHaveBeenCalled();
  });

  it("matches emails to jobs and returns proposals only", async () => {
    (getStoredEmailSettings as any).mockResolvedValue(settings);
    (fetchRecentEmails as any).mockResolvedValue([
      {
        uid: 1,
        from: "jobs@acme.example",
        subject: "Technical interview",
        date: "",
        text: "Acme invites you to a technical interview.",
      },
      {
        uid: 2,
        from: "news@example.com",
        subject: "Weekly digest",
        date: "",
        text: "Nothing about your applications.",
      },
    ]);
    (prisma.job.findMany as any).mockResolvedValue([
      {
        id: "job-1",
        JobTitle: { label: "Backend Engineer" },
        Company: { label: "Acme" },
      },
    ]);
    (analyzeSignalForUser as any).mockResolvedValue({
      signal: "interview",
      stageTypeId: "st-1",
      summary: "Technical interview invite",
      confidence: 0.9,
    });

    const result = await scanEmailSignals();

    expect(result.success).toBe(true);
    if (result.success && result.data) {
      expect(result.data).toHaveLength(1);
      expect(result.data[0].jobId).toBe("job-1");
      expect(result.data[0].signal.signal).toBe("interview");
    }
    expect(analyzeSignalForUser).toHaveBeenCalledTimes(1);
  });
});
