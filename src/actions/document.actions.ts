"use server";
import { randomUUID } from "crypto";
import prisma from "@/lib/db";
import { handleError } from "@/lib/utils";
import { requireUser } from "./shared";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import {
  DocumentDraftSchema,
  GenerateDocumentInputSchema,
} from "@/models/document.schema";
import {
  ApplicationDocumentData,
  ApplicationDocumentKind,
  AtsReport,
  DocumentDraft,
} from "@/models/document.model";
import type { ActionResult } from "@/models/action.model";
import { runWorkflow } from "./workflow.actions";
import { getCandidateProfile } from "./candidateProfile.actions";
import { renderDocumentPdf } from "@/lib/documents/render";
import { extractPdfText } from "@/lib/documents/pdfText";
import { buildAtsReport } from "@/lib/documents/ats";
import { removeDocumentFile, saveDocumentPdf } from "@/lib/documentFiles";

type DocumentRow = {
  id: string;
  kind: string;
  title: string;
  version: number;
  source: string;
  pdfPath: string | null;
  atsScore: number | null;
  atsData: string | null;
  jobId: string | null;
  workflowRunId: string | null;
  createdAt: Date;
  updatedAt: Date;
};

const parseJson = <T>(value: string | null, fallback: T): T => {
  if (!value) return fallback;
  try {
    return JSON.parse(value) as T;
  } catch {
    return fallback;
  }
};

const toDocumentData = (row: DocumentRow): ApplicationDocumentData => ({
  id: row.id,
  kind: row.kind as ApplicationDocumentKind,
  title: row.title,
  version: row.version,
  source: parseJson<DocumentDraft>(row.source, {
    kind: "cv",
    headline: "",
    summary: "",
    experience: [],
    skills: [],
  }),
  pdfPath: row.pdfPath,
  atsScore: row.atsScore,
  atsData: parseJson<AtsReport | null>(row.atsData, null),
  jobId: row.jobId,
  workflowRunId: row.workflowRunId,
  createdAt: row.createdAt,
  updatedAt: row.updatedAt,
});

// Runs the document workflow (draft -> review -> revise), renders the PDF,
// scores the posting keywords against its text layer, and stores both.
export const generateApplicationDocument = async (
  rawInput: z.input<typeof GenerateDocumentInputSchema>,
): Promise<ActionResult<ApplicationDocumentData>> => {
  let savedPath: string | null = null;
  try {
    const user = await requireUser();
    const input = GenerateDocumentInputSchema.parse(rawInput);

    const run = await runWorkflow({ workflow: "document", input });
    if (!run.success) return run;
    if (!run.data?.output) {
      return { success: false, message: "The document workflow returned nothing." };
    }
    const draft = DocumentDraftSchema.parse(run.data.output);

    const profileResult = await getCandidateProfile();
    const profile = profileResult.success ? (profileResult.data ?? null) : null;

    const pdf = await renderDocumentPdf(draft, profile);
    const documentId = randomUUID();
    savedPath = await saveDocumentPdf(user.id, documentId, pdf);

    let ats: AtsReport | null = null;
    try {
      const text = await extractPdfText(new Uint8Array(pdf));
      ats = buildAtsReport(input.jobDescription, text);
    } catch {
      // A PDF we cannot read back still counts as a document; ATS is optional.
      ats = null;
    }

    const title = `${input.kind === "cv" ? "CV" : "Cover letter"} · ${
      input.company || "Untitled"
    }${input.jobTitle ? ` · ${input.jobTitle}` : ""}`;
    const previous = await prisma.applicationDocument.count({
      where: { userId: user.id, title },
    });

    const row = await prisma.applicationDocument.create({
      data: {
        id: documentId,
        userId: user.id,
        kind: input.kind,
        title,
        version: previous + 1,
        source: JSON.stringify(draft),
        pdfPath: savedPath,
        atsScore: ats?.score ?? null,
        atsData: ats ? JSON.stringify(ats) : null,
        jobId: input.jobId ?? null,
        workflowRunId: run.data.id,
      },
    });

    revalidatePath("/dashboard/documents");
    return { success: true, data: toDocumentData(row as DocumentRow) };
  } catch (error) {
    if (savedPath) await removeDocumentFile(savedPath);
    return handleError(error, "Failed to generate the document.");
  }
};

export const listApplicationDocuments = async (
  kind?: ApplicationDocumentKind,
): Promise<ActionResult<ApplicationDocumentData[]>> => {
  try {
    const user = await requireUser();
    const rows = await prisma.applicationDocument.findMany({
      where: { userId: user.id, ...(kind ? { kind } : {}) },
      orderBy: { createdAt: "desc" },
      take: 100,
    });
    return {
      success: true,
      data: rows.map((row) => toDocumentData(row as DocumentRow)),
    };
  } catch (error) {
    return handleError(error, "Failed to load documents.");
  }
};

export const listJobDocuments = async (
  jobId: string,
): Promise<ActionResult<ApplicationDocumentData[]>> => {
  try {
    const user = await requireUser();
    const rows = await prisma.applicationDocument.findMany({
      where: { userId: user.id, jobId },
      orderBy: { createdAt: "desc" },
      take: 100,
    });
    return {
      success: true,
      data: rows.map((row) => toDocumentData(row as DocumentRow)),
    };
  } catch (error) {
    return handleError(error, "Failed to load job documents.");
  }
};

export const getApplicationDocument = async (  id: string,
): Promise<ActionResult<ApplicationDocumentData>> => {
  try {
    const user = await requireUser();
    const row = await prisma.applicationDocument.findFirst({
      where: { id, userId: user.id },
    });
    if (!row) return { success: false, message: "Document not found." };
    return { success: true, data: toDocumentData(row as DocumentRow) };
  } catch (error) {
    return handleError(error, "Failed to load the document.");
  }
};

export const deleteApplicationDocument = async (
  id: string,
): Promise<ActionResult<{ id: string }>> => {
  try {
    const user = await requireUser();
    const row = await prisma.applicationDocument.findFirst({
      where: { id, userId: user.id },
    });
    if (!row) return { success: false, message: "Document not found." };

    await prisma.applicationDocument.delete({ where: { id: row.id } });
    if (row.pdfPath) await removeDocumentFile(row.pdfPath);
    revalidatePath("/dashboard/documents");
    return { success: true, data: { id: row.id } };
  } catch (error) {
    return handleError(error, "Failed to delete the document.");
  }
};
