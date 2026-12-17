import {
  getCoverLetterList,
  createCoverLetter,
  updateCoverLetter,
  deleteCoverLetterById,
  generateCoverLetterForJob,
  generateCoverLetterPairForJob,
} from "@/actions/coverLetter.actions";
import { getCurrentUser } from "@/utils/user.utils";
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

vi.mock("@prisma/client", () => {
  const mPrismaClient = {
    coverLetter: {
      findMany: vi.fn(),
      findFirst: vi.fn(),
      count: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
      delete: vi.fn(),
    },
    jobCoverLetter: {
      create: vi.fn(),
    },
    profile: {
      findFirst: vi.fn(),
      create: vi.fn(),
    },
    job: {
      findUnique: vi.fn(),
      update: vi.fn(),
    },
    $transaction: vi.fn(),
  };
  return { PrismaClient: vi.fn(function() { return mPrismaClient; }) };
});

vi.mock("@/utils/user.utils", () => ({
  getCurrentUser: vi.fn(),
}));

describe("coverLetterActions", () => {
  const mockUser = { id: "user-id" };
  const mockCoverLetter = {
    id: "cl-id",
    profileId: "profile-id",
    title: "My Cover Letter",
    content: "This is the content of my cover letter for the position.",
    createdAt: new Date(),
    updatedAt: new Date(),
    _count: { Job: 0 },
  };

  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe("getCoverLetterList", () => {
    it("should return cover letter list with default parameters", async () => {
      (getCurrentUser as any).mockResolvedValue(mockUser);
      (prisma.coverLetter.findMany as any).mockResolvedValue([
        mockCoverLetter,
      ]);
      (prisma.coverLetter.count as any).mockResolvedValue(1);

      const result = await getCoverLetterList();

      expect(result).toEqual({
        success: true,
        data: [mockCoverLetter],
        total: 1,
      });
      expect(prisma.coverLetter.findMany).toHaveBeenCalledWith({
        where: {
          profile: { userId: mockUser.id },
        },
        skip: 0,
        take: 25,
        select: {
          id: true,
          profileId: true,
          title: true,
          content: true,
          language: true,
          createdAt: true,
          updatedAt: true,
          _count: {
            select: { Job: true, jobLinks: true },
          },
        },
        orderBy: { createdAt: "desc" },
      });
      expect(prisma.coverLetter.count).toHaveBeenCalledWith({
        where: {
          profile: { userId: mockUser.id },
        },
      });
    });

    it("should return cover letter list with pagination", async () => {
      (getCurrentUser as any).mockResolvedValue(mockUser);
      (prisma.coverLetter.findMany as any).mockResolvedValue([]);
      (prisma.coverLetter.count as any).mockResolvedValue(15);

      const result = await getCoverLetterList(2, 5);

      expect(result).toEqual({
        success: true,
        data: [],
        total: 15,
      });
      expect(prisma.coverLetter.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          skip: 5,
          take: 5,
        }),
      );
    });

    it("should return error when user is not authenticated", async () => {
      (getCurrentUser as any).mockResolvedValue(null);

      const result = await getCoverLetterList();

      expect(result).toEqual({
        success: false,
        message: "Not authenticated",
      });
    });

    it("should handle database errors", async () => {
      (getCurrentUser as any).mockResolvedValue(mockUser);
      (prisma.coverLetter.findMany as any).mockRejectedValue(
        new Error("Database error"),
      );

      const result = await getCoverLetterList();

      expect(result).toEqual({
        success: false,
        message: "Database error",
      });
    });
  });

  describe("createCoverLetter", () => {
    it("should create a cover letter when profile exists", async () => {
      (getCurrentUser as any).mockResolvedValue(mockUser);
      (prisma.coverLetter.findFirst as any).mockResolvedValue(null);
      (prisma.profile.findFirst as any).mockResolvedValue({
        id: "profile-id",
      });
      (prisma.coverLetter.create as any).mockResolvedValue(
        mockCoverLetter,
      );

      const result = await createCoverLetter(
        "My Cover Letter",
        "This is the content of my cover letter for the position.",
      );

      expect(result).toEqual({
        success: true,
        data: mockCoverLetter,
      });
      expect(prisma.coverLetter.create).toHaveBeenCalledWith({
        data: {
          profileId: "profile-id",
          title: "My Cover Letter",
          content:
            "This is the content of my cover letter for the position.",
        },
      });
    });

    it("should create a profile and cover letter when no profile exists", async () => {
      (getCurrentUser as any).mockResolvedValue(mockUser);
      (prisma.coverLetter.findFirst as any).mockResolvedValue(null);
      (prisma.profile.findFirst as any).mockResolvedValue(null);
      (prisma.profile.create as any).mockResolvedValue({
        id: "new-profile-id",
      });

      const result = await createCoverLetter("New CL", "Content for the new cover letter here.");

      expect(result).toEqual({
        success: true,
        data: { id: "new-profile-id" },
      });
      expect(prisma.profile.create).toHaveBeenCalledWith({
        data: {
          userId: mockUser.id,
          coverLetters: {
            create: [
              { title: "New CL", content: "Content for the new cover letter here." },
            ],
          },
        },
      });
      expect(prisma.coverLetter.create).not.toHaveBeenCalled();
    });

    it("should return error when title already exists", async () => {
      (getCurrentUser as any).mockResolvedValue(mockUser);
      (prisma.coverLetter.findFirst as any).mockResolvedValue(
        mockCoverLetter,
      );

      const result = await createCoverLetter(
        "My Cover Letter",
        "Some content for the cover letter.",
      );

      expect(result).toEqual({
        success: false,
        message: "Cover letter title already exists!",
      });
      expect(prisma.coverLetter.create).not.toHaveBeenCalled();
      expect(prisma.profile.create).not.toHaveBeenCalled();
    });

    it("should check title case-insensitively with trimming", async () => {
      (getCurrentUser as any).mockResolvedValue(mockUser);
      (prisma.coverLetter.findFirst as any).mockResolvedValue(null);
      (prisma.profile.findFirst as any).mockResolvedValue({
        id: "profile-id",
      });
      (prisma.coverLetter.create as any).mockResolvedValue(
        mockCoverLetter,
      );

      await createCoverLetter(
        "  My Cover Letter  ",
        "This is the content of my cover letter for the position.",
      );

      expect(prisma.coverLetter.findFirst).toHaveBeenCalledWith({
        where: {
          title: "my cover letter",
          profile: { userId: mockUser.id },
        },
      });
    });

    it("should return error when user is not authenticated", async () => {
      (getCurrentUser as any).mockResolvedValue(null);

      const result = await createCoverLetter("Title", "Some content here.");

      expect(result).toEqual({
        success: false,
        message: "Not authenticated",
      });
    });

    it("should handle database errors", async () => {
      (getCurrentUser as any).mockResolvedValue(mockUser);
      (prisma.coverLetter.findFirst as any).mockRejectedValue(
        new Error("Database error"),
      );

      const result = await createCoverLetter("Title", "Some content here.");

      expect(result).toEqual({
        success: false,
        message: "Database error",
      });
    });
  });

  describe("updateCoverLetter", () => {
    it("should update a cover letter successfully", async () => {
      (getCurrentUser as any).mockResolvedValue(mockUser);
      const updated = { ...mockCoverLetter, title: "Updated Title" };
      (prisma.coverLetter.update as any).mockResolvedValue(updated);

      const result = await updateCoverLetter(
        "cl-id",
        "Updated Title",
        "Updated content for the cover letter.",
      );

      expect(result).toEqual({
        success: true,
        data: updated,
      });
      expect(prisma.coverLetter.update).toHaveBeenCalledWith({
        where: { id: "cl-id", profile: { userId: "user-id" } },
        data: { title: "Updated Title", content: "Updated content for the cover letter." },
      });
    });

    it("should return error when user is not authenticated", async () => {
      (getCurrentUser as any).mockResolvedValue(null);

      const result = await updateCoverLetter("cl-id", "Title", "Content");

      expect(result).toEqual({
        success: false,
        message: "Not authenticated",
      });
    });

    it("should handle database errors", async () => {
      (getCurrentUser as any).mockResolvedValue(mockUser);
      (prisma.coverLetter.update as any).mockRejectedValue(
        new Error("Database error"),
      );

      const result = await updateCoverLetter("cl-id", "Title", "Content");

      expect(result).toEqual({
        success: false,
        message: "Database error",
      });
    });
  });

  describe("deleteCoverLetterById", () => {
    it("should delete a cover letter successfully", async () => {
      (getCurrentUser as any).mockResolvedValue(mockUser);
      (prisma.coverLetter.delete as any).mockResolvedValue(
        mockCoverLetter,
      );

      const result = await deleteCoverLetterById("cl-id");

      expect(result).toEqual({ success: true });
      expect(prisma.coverLetter.delete).toHaveBeenCalledWith({
        where: { id: "cl-id", profile: { userId: "user-id" } },
      });
    });

    it("should return error when user is not authenticated", async () => {
      (getCurrentUser as any).mockResolvedValue(null);

      const result = await deleteCoverLetterById("cl-id");

      expect(result).toEqual({
        success: false,
        message: "Not authenticated",
      });
    });

    it("should handle database errors", async () => {
      (getCurrentUser as any).mockResolvedValue(mockUser);
      (prisma.coverLetter.delete as any).mockRejectedValue(
        new Error("Database error"),
      );

      const result = await deleteCoverLetterById("cl-id");

      expect(result).toEqual({
        success: false,
        message: "Database error",
      });
    });
  });
});

const markdown = "Dear Hiring Manager,\n\nI build platforms.\n\nSincerely,\nK";

describe("generateCoverLetterForJob", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    (getCurrentUser as any).mockResolvedValue({ id: "user-1" });
    (prisma.$transaction as any).mockImplementation(async (fn: any) =>
      fn(prisma),
    );
    (prisma.profile.findFirst as any).mockResolvedValue({ id: "profile-1" });
    (prisma.coverLetter.findMany as any).mockResolvedValue([]);
    (prisma.coverLetter.create as any).mockResolvedValue({
      id: "cl-1",
      title: "Senior Engineer - Acme",
    });
    (prisma.job.findUnique as any).mockResolvedValue({
      id: "job-1",
      JobTitle: { label: "Senior Engineer" },
      Company: { label: "Acme" },
    });
  });

  it("rejects when unauthenticated", async () => {
    (getCurrentUser as any).mockResolvedValue(null);
    const result = await generateCoverLetterForJob("job-1", markdown);
    expect(result.success).toBe(false);
    expect(prisma.coverLetter.create).not.toHaveBeenCalled();
  });

  it("scopes the job lookup by userId", async () => {
    await generateCoverLetterForJob("job-1", markdown);
    expect(prisma.job.findUnique).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: "job-1", userId: "user-1" },
      }),
    );
  });

  it("rejects a job the caller does not own", async () => {
    (prisma.job.findUnique as any).mockResolvedValue(null);
    const result = await generateCoverLetterForJob("job-1", markdown);
    expect(result.success).toBe(false);
    expect(prisma.coverLetter.create).not.toHaveBeenCalled();
  });

  it("rejects content that is too short", async () => {
    const result = await generateCoverLetterForJob("job-1", "hi");
    expect(result.success).toBe(false);
    expect(prisma.coverLetter.create).not.toHaveBeenCalled();
  });

  it("stores markdown converted to HTML", async () => {
    await generateCoverLetterForJob("job-1", markdown);
    const arg = (prisma.coverLetter.create as any).mock.calls[0][0];
    expect(arg.data.content).toContain("<p>");
    expect(arg.data.content).toContain("I build platforms.");
    expect(arg.data.profileId).toBe("profile-1");
  });

  it("escapes raw HTML from the model", async () => {
    await generateCoverLetterForJob(
      "job-1",
      "Dear Hiring Manager,\n\n<script>alert(1)</script>\n\nSincerely,",
    );
    const arg = (prisma.coverLetter.create as any).mock.calls[0][0];
    expect(arg.data.content).not.toContain("<script>");
  });

  it("titles from the job and uniquifies against existing letters", async () => {
    (prisma.coverLetter.findMany as any).mockResolvedValue([
      { title: "Senior Engineer - Acme" },
    ]);
    await generateCoverLetterForJob("job-1", markdown);
    const arg = (prisma.coverLetter.create as any).mock.calls[0][0];
    expect(arg.data.title).toBe("Senior Engineer - Acme (2)");
  });

  it("links the new letter to the job", async () => {
    await generateCoverLetterForJob("job-1", markdown);
    expect(prisma.job.update).toHaveBeenCalledWith({
      where: { id: "job-1", userId: "user-1" },
      data: { coverLetterId: "cl-1" },
    });
  });

  it("never updates an existing cover letter", async () => {
    await generateCoverLetterForJob("job-1", markdown);
    expect(prisma.coverLetter.update).not.toHaveBeenCalled();
  });
});

describe("generateCoverLetterPairForJob", () => {
  const english = "Dear Hiring Manager,\n\nI build platforms.\n\nSincerely,\nK";
  const ukrainian =
    "Шановний Hiring Manager,\n\nЯ розробляю платформи.\n\nЗ повагою,\nК";

  beforeEach(() => {
    vi.clearAllMocks();
    (getCurrentUser as any).mockResolvedValue({ id: "user-1" });
    (prisma.$transaction as any).mockImplementation(async (fn: any) =>
      fn(prisma),
    );
    (prisma.profile.findFirst as any).mockResolvedValue({ id: "profile-1" });
    (prisma.coverLetter.findMany as any).mockResolvedValue([]);
    (prisma.coverLetter.create as any)
      .mockResolvedValueOnce({
        id: "cl-en",
        title: "Senior Engineer - Acme (English)",
      })
      .mockResolvedValueOnce({
        id: "cl-uk",
        title: "Senior Engineer - Acme (Українська)",
      });
    (prisma.job.findUnique as any).mockResolvedValue({
      id: "job-1",
      JobTitle: { label: "Senior Engineer" },
      Company: { label: "Acme" },
    });
    (prisma.jobCoverLetter.create as any).mockResolvedValue({});
    (prisma.job.update as any).mockResolvedValue({});
  });

  it("saves the English letter and its Ukrainian translation as two documents", async () => {
    const result = await generateCoverLetterPairForJob(
      "job-1",
      english,
      ukrainian,
    );

    expect(result).toEqual({
      success: true,
      data: {
        english: { id: "cl-en", title: "Senior Engineer - Acme (English)" },
        ukrainian: {
          id: "cl-uk",
          title: "Senior Engineer - Acme (Українська)",
        },
      },
    });

    const creates = (prisma.coverLetter.create as any).mock.calls;
    expect(creates).toHaveLength(2);
    expect(creates[0][0].data).toMatchObject({
      profileId: "profile-1",
      language: "en",
      title: "Senior Engineer - Acme (English)",
    });
    expect(creates[0][0].data.content).toContain("<p>");
    expect(creates[0][0].data.content).toContain("I build platforms.");
    expect(creates[1][0].data).toMatchObject({
      profileId: "profile-1",
      language: "uk",
      title: "Senior Engineer - Acme (Українська)",
    });
    expect(creates[1][0].data.content).toContain("Я розробляю платформи.");
  });

  it("links both letters to the job and keeps the legacy pointer on English", async () => {
    await generateCoverLetterPairForJob("job-1", english, ukrainian);

    expect(prisma.jobCoverLetter.create).toHaveBeenCalledTimes(2);
    expect(prisma.jobCoverLetter.create).toHaveBeenNthCalledWith(1, {
      data: { jobId: "job-1", coverLetterId: "cl-en" },
    });
    expect(prisma.jobCoverLetter.create).toHaveBeenNthCalledWith(2, {
      data: { jobId: "job-1", coverLetterId: "cl-uk" },
    });
    expect(prisma.job.update).toHaveBeenCalledWith({
      where: { id: "job-1", userId: "user-1" },
      data: { coverLetterId: "cl-en" },
    });
  });

  it("uniquifies both variant titles against existing profile documents", async () => {
    (prisma.coverLetter.findMany as any).mockResolvedValue([
      { title: "Senior Engineer - Acme (English)" },
    ]);
    (prisma.coverLetter.create as any).mockReset();
    (prisma.coverLetter.create as any)
      .mockResolvedValueOnce({
        id: "cl-en",
        title: "Senior Engineer - Acme (English) (2)",
      })
      .mockResolvedValueOnce({
        id: "cl-uk",
        title: "Senior Engineer - Acme (Українська)",
      });

    await generateCoverLetterPairForJob("job-1", english, ukrainian);

    const creates = (prisma.coverLetter.create as any).mock.calls;
    expect(creates[0][0].data.title).toBe(
      "Senior Engineer - Acme (English) (2)",
    );
    expect(creates[1][0].data.title).toBe(
      "Senior Engineer - Acme (Українська)",
    );
  });

  it("escapes raw HTML in both letters", async () => {
    await generateCoverLetterPairForJob(
      "job-1",
      "Dear Hiring Manager,\n\n<script>alert(1)</script>\n\nSincerely,",
      "Шановний,\n\n<script>alert(2)</script>\n\nЗ повагою,",
    );
    const creates = (prisma.coverLetter.create as any).mock.calls;
    expect(creates[0][0].data.content).not.toContain("<script>");
    expect(creates[1][0].data.content).not.toContain("<script>");
  });

  it("rejects short content in either language without writing", async () => {
    const shortEnglish = await generateCoverLetterPairForJob(
      "job-1",
      "hi",
      ukrainian,
    );
    const shortUkrainian = await generateCoverLetterPairForJob(
      "job-1",
      english,
      "так",
    );
    expect(shortEnglish.success).toBe(false);
    expect(shortUkrainian.success).toBe(false);
    expect(prisma.coverLetter.create).not.toHaveBeenCalled();
  });

  it("rejects a job the caller does not own", async () => {
    (prisma.job.findUnique as any).mockResolvedValue(null);
    const result = await generateCoverLetterPairForJob(
      "job-1",
      english,
      ukrainian,
    );
    expect(result.success).toBe(false);
    expect(prisma.coverLetter.create).not.toHaveBeenCalled();
  });
});
