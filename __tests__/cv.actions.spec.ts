import { saveTailoredCvForJob } from "@/actions/cv.actions";
import prisma from "@/lib/db";
import { getCurrentUser } from "@/utils/user.utils";

vi.mock("@/lib/db", () => ({
  default: {
    job: { findFirst: vi.fn() },
    resume: { findFirst: vi.fn(), findMany: vi.fn() },
    $transaction: vi.fn(),
  },
}));
vi.mock("@/utils/user.utils", () => ({ getCurrentUser: vi.fn() }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

const db = prisma as unknown as {
  job: { findFirst: ReturnType<typeof vi.fn> };
  resume: {
    findFirst: ReturnType<typeof vi.fn>;
    findMany: ReturnType<typeof vi.fn>;
  };
  $transaction: ReturnType<typeof vi.fn>;
};

const tx = {
  resume: { create: vi.fn() },
  contactInfo: { create: vi.fn() },
  summary: { create: vi.fn() },
  resumeSection: { create: vi.fn() },
  skill: { createMany: vi.fn() },
  workExperience: { create: vi.fn() },
  education: { create: vi.fn() },
  licenseOrCertification: { create: vi.fn() },
  otherSection: { create: vi.fn() },
  job: { update: vi.fn() },
};

const master = {
  id: "master-1",
  profileId: "profile-1",
  title: "Master CV (Senior Backend)",
  ContactInfo: {
    firstName: "Alex",
    lastName: "Morgan",
    headline: "Old headline",
    email: "me@example.com",
    phone: "+15555550100",
    address: "Toronto, Canada",
    url1: "https://github.com/me",
    url1Label: "GitHub",
    url2: null,
    url2Label: null,
  },
  ResumeSections: [
    {
      sectionType: "summary",
      sectionTitle: "Summary",
      summary: { content: "<p>Old summary</p>" },
      workExperiences: [],
      educations: [],
      licenseOrCertifications: [],
      others: [],
      skills: [],
    },
    {
      sectionType: "skills",
      sectionTitle: "Skills",
      summary: null,
      workExperiences: [],
      educations: [],
      licenseOrCertifications: [],
      others: [],
      skills: [
        { tagId: "t1", category: "Programming", label: "PHP", Tag: { label: "PHP" } },
        { tagId: "t2", category: "Frameworks", label: "Laravel", Tag: { label: "Laravel" } },
        { tagId: "t3", category: "Data", label: "MySQL", Tag: { label: "MySQL" } },
      ],
    },
    {
      sectionType: "experience",
      sectionTitle: "Experience",
      summary: null,
      educations: [],
      licenseOrCertifications: [],
      others: [],
      skills: [],
      workExperiences: [
        {
          companyId: "c1",
          jobTitleId: "jt1",
          locationId: "loc1",
          startDate: new Date("2025-11-01T00:00:00Z"),
          endDate: new Date("2026-10-30T00:00:00Z"),
          description: "<p>Old intro</p><ul><li><p>Old bullet</p></li></ul>",
        },
        {
          companyId: "c2",
          jobTitleId: "jt2",
          locationId: "loc2",
          startDate: new Date("2025-03-01T00:00:00Z"),
          endDate: new Date("2025-10-01T00:00:00Z"),
          description: "<p>Keep this role</p>",
        },
      ],
    },
    {
      sectionType: "education",
      sectionTitle: "Education",
      summary: null,
      workExperiences: [],
      licenseOrCertifications: [],
      others: [],
      skills: [],
      educations: [
        {
          institution: "European University",
          degree: "Master's Degree",
          fieldOfStudy: "Computer Engineering",
          locationId: "loc-edu",
          startDate: new Date("2023-09-01T00:00:00Z"),
          endDate: new Date("2024-12-01T00:00:00Z"),
          description: "<p>Part-time</p>",
        },
      ],
    },
  ],
};

const draft = {
  headline: "Senior Laravel Engineer",
  summary: "Backend engineer with 10+ years of PHP and Laravel experience.",
  skills: ["Laravel", "PHP", "Invented"],
  experience: [
    { intro: "Health platform", bullets: ["Built the API"] },
  ],
};

describe("saveTailoredCvForJob", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    (getCurrentUser as any).mockResolvedValue({ id: "user-1" });
    db.job.findFirst.mockResolvedValue({
      id: "job-1",
      JobTitle: { label: "Frontend Developer" },
      Company: { label: "Acme" },
    });
    db.resume.findFirst.mockResolvedValue(master);
    db.resume.findMany.mockResolvedValue([{ title: "Master CV (Senior Backend)" }]);
    tx.resume.create.mockResolvedValue({ id: "new-resume" });
    tx.summary.create.mockResolvedValue({ id: "sum-1" });
    tx.resumeSection.create.mockResolvedValue({ id: "sec-1" });
    db.$transaction.mockImplementation(async (fn: any) => fn(tx));
  });

  it("creates a tailored copy owned by the user, links it to the job and keeps the master intact", async () => {
    const result = await saveTailoredCvForJob({
      jobId: "job-1",
      masterResumeId: "master-1",
      draft,
    });

    expect(result).toEqual({
      success: true,
      data: { id: "new-resume", title: "CV — Acme" },
    });
    expect(db.job.findFirst).toHaveBeenCalledWith({
      where: { id: "job-1", userId: "user-1" },
      include: { JobTitle: true, Company: true },
    });
    expect(db.resume.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: "master-1", profile: { userId: "user-1" } },
      }),
    );
    expect(tx.resume.create).toHaveBeenCalledWith({
      data: { profileId: "profile-1", title: "CV — Acme" },
      select: { id: true },
    });

    expect(tx.contactInfo.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        resumeId: "new-resume",
        firstName: "Alex",
        lastName: "Morgan",
        headline: "Senior Laravel Engineer",
        email: "me@example.com",
      }),
    });

    expect(tx.summary.create).toHaveBeenCalledWith({
      data: {
        content:
          "<p>Backend engineer with 10+ years of PHP and Laravel experience.</p>",
      },
    });

    const skillCall = tx.skill.createMany.mock.calls[0][0].data;
    expect(skillCall).toEqual([
      { resumeSectionId: "sec-1", tagId: "t2", category: "Frameworks", order: 0 },
      { resumeSectionId: "sec-1", tagId: "t1", category: "Programming", order: 1 },
    ]);

    const experiences = tx.workExperience.create.mock.calls.map((c) => c[0].data);
    expect(experiences).toHaveLength(2);
    expect(experiences[0]).toMatchObject({
      resumeSectionId: "sec-1",
      companyId: "c1",
      jobTitleId: "jt1",
      locationId: "loc1",
      description: "<p>Health platform</p><ul><li><p>Built the API</p></li></ul>",
    });
    // The second role was omitted by the model: the master description is
    // preserved verbatim rather than dropped or emptied.
    expect(experiences[1]).toMatchObject({
      companyId: "c2",
      jobTitleId: "jt2",
      description: "<p>Keep this role</p>",
    });

    expect(tx.education.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        resumeSectionId: "sec-1",
        institution: "European University",
      }),
    });
    expect(tx.job.update).toHaveBeenCalledWith({
      where: { id: "job-1", userId: "user-1" },
      data: { resumeId: "new-resume" },
    });
  });

  it("uses the job title in the title when the company title is taken", async () => {
    db.resume.findMany.mockResolvedValue([
      { title: "Master CV (Senior Backend)" },
      { title: "CV — Acme" },
    ]);
    const result = await saveTailoredCvForJob({
      jobId: "job-1",
      masterResumeId: "master-1",
      draft,
    });
    expect(result).toEqual({
      success: true,
      data: { id: "new-resume", title: "CV — Acme — Frontend Developer" },
    });
  });

  it("fails without touching the database when the master resume is not the caller's", async () => {
    db.resume.findFirst.mockResolvedValue(null);
    const result = await saveTailoredCvForJob({
      jobId: "job-1",
      masterResumeId: "someone-elses",
      draft,
    });
    expect(result.success).toBe(false);
    expect(db.$transaction).not.toHaveBeenCalled();
  });

  it("rejects an invalid draft before opening a transaction", async () => {
    const result = await saveTailoredCvForJob({
      jobId: "job-1",
      masterResumeId: "master-1",
      draft: { ...draft, summary: "too short" },
    });
    expect(result.success).toBe(false);
    expect(db.$transaction).not.toHaveBeenCalled();
  });
});
