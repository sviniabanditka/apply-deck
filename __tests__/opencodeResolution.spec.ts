import { resolveOpencodeBaseUrl } from "@/lib/agent/runtime/settings";
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

vi.mock("@prisma/client", () => {
  const mPrismaClient = {
    userSettings: { findUnique: vi.fn() },
    apiKey: { findUnique: vi.fn() },
  };
  return { PrismaClient: vi.fn(function () { return mPrismaClient; }) };
});

const originalEnv = process.env.OPENCODE_BASE_URL;

describe("resolveOpencodeBaseUrl", () => {
  afterEach(() => {
    if (originalEnv === undefined) delete process.env.OPENCODE_BASE_URL;
    else process.env.OPENCODE_BASE_URL = originalEnv;
    vi.clearAllMocks();
  });

  it("prefers the deployment env var over a stale saved localhost URL", async () => {
    process.env.OPENCODE_BASE_URL = "http://opencode:4096";
    (prisma.apiKey.findUnique as any).mockResolvedValue({
      encryptedKey: "http://127.0.0.1:4096",
      iv: "",
    });

    await expect(resolveOpencodeBaseUrl("user-id")).resolves.toBe(
      "http://opencode:4096",
    );
  });

  it("falls back to the saved API-key URL without env", async () => {
    delete process.env.OPENCODE_BASE_URL;
    (prisma.apiKey.findUnique as any).mockResolvedValue({
      encryptedKey: "http://127.0.0.1:49374",
      iv: "",
    });

    await expect(resolveOpencodeBaseUrl("user-id")).resolves.toBe(
      "http://127.0.0.1:49374",
    );
  });

  it("falls back to a non-default agent-settings URL", async () => {
    delete process.env.OPENCODE_BASE_URL;
    (prisma.apiKey.findUnique as any).mockResolvedValue(null);
    (prisma.userSettings.findUnique as any).mockResolvedValue({
      settings: JSON.stringify({
        agent: { opencodeBaseUrl: "http://127.0.0.1:49374" },
      }),
    });

    await expect(resolveOpencodeBaseUrl("user-id")).resolves.toBe(
      "http://127.0.0.1:49374",
    );
  });

  it("defaults to the standard local port", async () => {
    delete process.env.OPENCODE_BASE_URL;
    (prisma.apiKey.findUnique as any).mockResolvedValue(null);
    (prisma.userSettings.findUnique as any).mockResolvedValue(null);

    await expect(resolveOpencodeBaseUrl("user-id")).resolves.toBe(
      "http://127.0.0.1:4096",
    );
  });
});
