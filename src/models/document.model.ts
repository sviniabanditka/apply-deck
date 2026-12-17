// A generated CV or cover letter: the structured draft, the rendered PDF,
// and the ATS keyword report computed from the PDF's text layer.

export type ApplicationDocumentKind = "cv" | "cover-letter";

export interface CvDraftExperience {
  title: string;
  company: string;
  period?: string;
  bullets: string[];
}

export interface CvDraft {
  kind: "cv";
  headline: string;
  summary: string;
  experience: CvDraftExperience[];
  skills: string[];
  education?: string[];
}

export interface CoverLetterDraft {
  kind: "cover-letter";
  greeting: string;
  paragraphs: string[];
  closing: string;
}

export type DocumentDraft = CvDraft | CoverLetterDraft;

export interface AtsReport {
  score: number; // posting-term coverage, 0-100
  matched: string[];
  missing: string[];
  docTerms: number;
  postingTerms: number;
}

export interface ApplicationDocumentData {
  id: string;
  kind: ApplicationDocumentKind;
  title: string;
  version: number;
  source: DocumentDraft;
  pdfPath?: string | null;
  atsScore?: number | null;
  atsData?: AtsReport | null;
  jobId?: string | null;
  workflowRunId?: string | null;
  createdAt: Date;
  updatedAt: Date;
}
