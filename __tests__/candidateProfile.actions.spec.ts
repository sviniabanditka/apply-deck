import {
  getCandidateProfile,
  importCandidateProfileMarkdown,
  saveCandidateProfile,
} from "@/actions/candidateProfile.actions";
import { getCurrentUser } from "@/utils/user.utils";
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

vi.mock("@prisma/client", () => {
  const mPrismaClient = {
    candidateProfile: {
      findUnique: vi.fn(),
      upsert: vi.fn(),
    },
  };
  return { PrismaClient: vi.fn(function () { return mPrismaClient; }) };
});

vi.mock("@/utils/user.utils", () => ({
  getCurrentUser: vi.fn(),
}));

vi.mock("next/cache", () => ({
  revalidatePath: vi.fn(),
}));

const row = (overrides: Record<string, unknown> = {}) => ({
  id: "profile-id",
  userId: "user-id",
  fullName: "Jane Doe",
  headline: null,
  email: "jane@example.com",
  phone: null,
  location: "Kyiv",
  profileMarkdown: "# Profile",
  behavioralMarkdown: "",
  writingStyleMarkdown: "",
  preferences: JSON.stringify({ salaryBaseline: "3000 USD" }),
  createdAt: new Date("2026-01-01"),
  updatedAt: new Date("2026-01-02"),
  ...overrides,
});

describe("candidateProfile.actions", () => {
  const mockUser = { id: "user-id" };

  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe("getCandidateProfile", () => {
    it("returns empty defaults when the user has no profile yet", async () => {
      (getCurrentUser as any).mockResolvedValue(mockUser);
      (prisma.candidateProfile.findUnique as any).mockResolvedValue(null);

      const result = await getCandidateProfile();

      expect(result.success).toBe(true);
      if (result.success) {
        expect(result.data?.userId).toBe("user-id");
        expect(result.data?.preferences?.targetRoles).toEqual([]);
      }
    });

    it("returns the stored profile with parsed preferences", async () => {
      (getCurrentUser as any).mockResolvedValue(mockUser);
      (prisma.candidateProfile.findUnique as any).mockResolvedValue(row());

      const result = await getCandidateProfile();

      expect(result.success).toBe(true);
      if (result.success) {
        expect(result.data?.fullName).toBe("Jane Doe");
        expect(result.data?.preferences?.salaryBaseline).toBe("3000 USD");
        expect(result.data?.preferences?.languages).toEqual([]);
      }
    });

    it("fails cleanly when nobody is signed in", async () => {
      (getCurrentUser as any).mockResolvedValue(null);

      const result = await getCandidateProfile();

      expect(result.success).toBe(false);
    });
  });

  describe("saveCandidateProfile", () => {
    it("upserts the profile for the current user", async () => {
      (getCurrentUser as any).mockResolvedValue(mockUser);
      (prisma.candidateProfile.upsert as any).mockResolvedValue(
        row({ fullName: "Jane Doe" }),
      );

      const result = await saveCandidateProfile({
        fullName: "Jane Doe",
        headline: "",
        email: "jane@example.com",
        phone: "",
        location: "Kyiv",
        profileMarkdown: "# Profile",
        behavioralMarkdown: "",
        writingStyleMarkdown: "",
        preferences: {
          salaryBaseline: "3000 USD",
          targetRoles: ["Backend"],
          targetSectors: [],
          dealBreakers: [],
          languages: [{ language: "English", level: "B2" }],
        },
      });

      expect(result.success).toBe(true);
      expect(prisma.candidateProfile.upsert).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { userId: "user-id" },
          create: expect.objectContaining({ userId: "user-id" }),
        }),
      );
      const call = (prisma.candidateProfile.upsert as any).mock.calls[0][0];
      const preferences = JSON.parse(call.update.preferences);
      expect(preferences.targetRoles).toEqual(["Backend"]);
      expect(call.update.phone).toBeNull();
    });

    it("rejects an invalid email before touching the database", async () => {
      (getCurrentUser as any).mockResolvedValue(mockUser);

      const result = await saveCandidateProfile({
        fullName: "",
        headline: "",
        email: "not-an-email",
        phone: "",
        location: "",
        profileMarkdown: "",
        behavioralMarkdown: "",
        writingStyleMarkdown: "",
      });

      expect(result.success).toBe(false);
      expect(prisma.candidateProfile.upsert).not.toHaveBeenCalled();
    });
  });

  describe("importCandidateProfileMarkdown", () => {
    it("keeps existing preferences it did not extract", async () => {
      (getCurrentUser as any).mockResolvedValue(mockUser);
      (prisma.candidateProfile.findUnique as any).mockResolvedValue(
        row({
          preferences: JSON.stringify({
            targetRoles: ["Backend"],
            languages: [{ language: "English", level: "B2" }],
          }),
        }),
      );
      (prisma.candidateProfile.upsert as any).mockResolvedValue(row());

      const result = await importCandidateProfileMarkdown({
        profileMarkdown: [
          "- **Name:** Jane Doe",
          "- **Email:** jane@example.com",
          "- **Salary baseline:** 4000 USD",
        ].join("\n"),
      });

      expect(result.success).toBe(true);
      const call = (prisma.candidateProfile.upsert as any).mock.calls[0][0];
      const preferences = JSON.parse(call.update.preferences);
      expect(preferences.targetRoles).toEqual(["Backend"]);
      expect(preferences.salaryBaseline).toBe("4000 USD");
      expect(call.update.behavioralMarkdown).toBe("");
    });
  });
});
