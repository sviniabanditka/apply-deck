import {
  deleteApplicationDocument,
  generateApplicationDocument,
  listApplicationDocuments,
} from "@/actions/document.actions";
import { runWorkflow } from "@/actions/workflow.actions";
import { getCandidateProfile } from "@/actions/candidateProfile.actions";
import { renderDocumentPdf } from "@/lib/documents/render";
import { extractPdfText } from "@/lib/documents/pdfText";
import { buildAtsReport } from "@/lib/documents/ats";
import { saveDocumentPdf, removeDocumentFile } from "@/lib/documentFiles";
import { getCurrentUser } from "@/utils/user.utils";
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

vi.mock("@prisma/client", () => {
  const mPrismaClient = {
    applicationDocument: {
      create: vi.fn(),
      count: vi.fn(),
      findMany: vi.fn(),
      findFirst: vi.fn(),
      delete: vi.fn(),
    },
  };
  return { PrismaClient: vi.fn(function () { return mPrismaClient; }) };
});

vi.mock("@/utils/user.utils", () => ({ getCurrentUser: vi.fn() }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/actions/workflow.actions", () => ({ runWorkflow: vi.fn() }));
vi.mock("@/actions/candidateProfile.actions", () => ({
  getCandidateProfile: vi.fn(),
}));
vi.mock("@/lib/documents/render", () => ({ renderDocumentPdf: vi.fn() }));
vi.mock("@/lib/documents/pdfText", () => ({ extractPdfText: vi.fn() }));
vi.mock("@/lib/documents/ats", () => ({ buildAtsReport: vi.fn() }));
vi.mock("@/lib/documentFiles", () => ({
  saveDocumentPdf: vi.fn(),
  removeDocumentFile: vi.fn(),
}));

const input = {
  kind: "cv" as const,
  jobTitle: "Backend Engineer",
  company: "Acme",
  jobDescription: "Laravel, PHP, MySQL and Redis. ".repeat(3),
};

const draft = {
  kind: "cv" as const,
  headline: "Backend engineer",
  summary: "10 years of PHP",
  experience: [],
  skills: ["PHP"],
};

const row = {
  id: "doc-1",
  kind: "cv",
  title: "CV · Acme · Backend Engineer",
  version: 1,
  source: JSON.stringify(draft),
  pdfPath: "/data/files/documents/user-id/doc-1.pdf",
  atsScore: 42,
  atsData: JSON.stringify({
    score: 42,
    matched: ["php"],
    missing: ["redis"],
    docTerms: 10,
    postingTerms: 20,
  }),
  jobId: null,
  workflowRunId: "run-1",
  createdAt: new Date("2026-12-09"),
  updatedAt: new Date("2026-12-09"),
};

describe("document.actions", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    (getCurrentUser as any).mockResolvedValue({ id: "user-id" });
    (getCandidateProfile as any).mockResolvedValue({
      success: true,
      data: { fullName: "Jane" },
    });
    (runWorkflow as any).mockResolvedValue({
      success: true,
      data: { id: "run-1", output: draft },
    });
    (renderDocumentPdf as any).mockResolvedValue(Buffer.from("%PDF-1.4 test"));
    (saveDocumentPdf as any).mockResolvedValue(
      "/data/files/documents/user-id/doc-1.pdf",
    );
    (extractPdfText as any).mockResolvedValue("Senior PHP engineer, Laravel");
    (buildAtsReport as any).mockReturnValue({
      score: 42,
      matched: ["php"],
      missing: ["redis"],
      docTerms: 10,
      postingTerms: 20,
    });
    (prisma.applicationDocument.count as any).mockResolvedValue(0);
    (prisma.applicationDocument.create as any).mockResolvedValue(row);
  });

  it("runs the workflow, renders the PDF, scores ATS and stores the document", async () => {
    const result = await generateApplicationDocument(input);

    expect(result.success).toBe(true);
    if (result.success && result.data) {
      expect(result.data.kind).toBe("cv");
      expect(result.data.atsData?.score).toBe(42);
    }
    expect(runWorkflow).toHaveBeenCalledWith({
      workflow: "document",
      input: expect.objectContaining({ kind: "cv" }),
    });
    expect(renderDocumentPdf).toHaveBeenCalledWith(draft, { fullName: "Jane" });
    expect(prisma.applicationDocument.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        userId: "user-id",
        kind: "cv",
        version: 1,
        atsScore: 42,
        workflowRunId: "run-1",
      }),
    });
  });

  it("returns the workflow failure and writes nothing", async () => {
    (runWorkflow as any).mockResolvedValue({
      success: false,
      message: "model exploded",
    });

    const result = await generateApplicationDocument(input);

    expect(result.success).toBe(false);
    expect(prisma.applicationDocument.create).not.toHaveBeenCalled();
    expect(renderDocumentPdf).not.toHaveBeenCalled();
  });

  it("rejects a too-short posting before running anything", async () => {
    const result = await generateApplicationDocument({
      ...input,
      jobDescription: "short",
    });
    expect(result.success).toBe(false);
    expect(runWorkflow).not.toHaveBeenCalled();
  });

  it("lists documents newest first", async () => {
    (prisma.applicationDocument.findMany as any).mockResolvedValue([row]);
    const result = await listApplicationDocuments();
    expect(result.success).toBe(true);
    if (result.success && result.data) {
      expect(result.data[0].title).toContain("Acme");
    }
    expect(prisma.applicationDocument.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { userId: "user-id" },
        orderBy: { createdAt: "desc" },
      }),
    );
  });

  it("deletes the row and its PDF", async () => {
    (prisma.applicationDocument.findFirst as any).mockResolvedValue(row);
    (prisma.applicationDocument.delete as any).mockResolvedValue(row);

    const result = await deleteApplicationDocument("doc-1");

    expect(result.success).toBe(true);
    expect(removeDocumentFile).toHaveBeenCalledWith(row.pdfPath);
  });
});
