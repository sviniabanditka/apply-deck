import type { DescriptionCompleteness } from "@/models/job.model";
import type { JobMatchScores, ResumeScores } from "@/models/ai.schemas";

// Dependency-free by design: client components import these types, so nothing
// here may pull in Prisma or server-only code. Type-only imports are erased.

export type PageContext = {
  route?: string;
  jobId?: string;
  resumeId?: string;
};

// Custom data part, not a FileUIPart: a file part is a standard type that
// convertToModelMessages would carry to the model in full, defeating head
// truncation. Data parts are dropped, which is why the head is injected.
export const AGENT_PASTE_PART_TYPE = "data-paste";

export type AgentPastePartData = {
  id: string;
  text: string;
  chars: number;
  truncated: boolean;
  consumed?: boolean;
};

export type AgentPastePart = {
  type: typeof AGENT_PASTE_PART_TYPE;
  id?: string;
  data: AgentPastePartData;
};

export function isAgentPastePart(part: unknown): part is AgentPastePart {
  const candidate = part as AgentPastePart | undefined;
  return (
    !!candidate &&
    candidate.type === AGENT_PASTE_PART_TYPE &&
    typeof candidate.data?.text === "string"
  );
}

export type AgentResolvedEntity = {
  id: string;
  label: string;
  created: boolean;
};

// What add_job returns to the model AND to the result card. The card composes
// its own copy from these fields — never from createJobFromNames' message,
// which is MCP-facing protocol text naming tools the chat does not expose.
export type AgentAddJobResult = {
  created: boolean;
  jobId?: string;
  duplicateOf?: { id: string; title: string; company: string };
  resolutions: AgentResolvedEntity[];
  descriptionSource?: "pasted" | "model";
  descriptionChars?: number;
  descriptionCompleteness?: DescriptionCompleteness;
  validationError?: string;
  // The card renders validationError verbatim, so a recovery instruction
  // written at the model reaches the user as prose about itself. Set this
  // wherever the two audiences need different words; Zod's own messages name
  // the field and its values and read fine unaided, so they leave it unset.
  displayError?: string;
};

// Which rule picked the resume. Surfaced so the result card can say "your
// default resume" instead of leaving the user guessing which one was read.
export type AgentResumeSource = "named" | "page" | "default" | "only";

// What get_resume returns to the model AND to the result card. resumeText is
// the only large field; the card must never render it.
export type AgentGetResumeResult =
  | {
      status: "ok";
      resumeId: string;
      title: string;
      resumeText: string;
      chars: number;
      truncated: boolean;
      source: AgentResumeSource;
      ambiguousTitle?: boolean;
    }
  | { status: "needs_selection"; resumes: { id: string; title: string }[] }
  | { status: "no_resumes" }
  | { status: "unreadable"; title: string; reason: string };

// Transient stream part carrying a nested generation's tokens. It is never
// persisted: the finished artifact lands in the tool result, and keeping both
// would duplicate it in storage and in model context. Shared by review_resume
// and match_job — the toolCallId key is what keeps two of them apart.
export const AGENT_NESTED_STREAM_PART_TYPE = "data-nested-stream";

export type AgentNestedStreamData = { delta: string };

// What review_resume returns to the model AND to the result card. The resume
// text is deliberately absent — follow-ups answer from `body`, not from the
// serialization.
export type AgentReviewResumeResult =
  | {
      status: "ok";
      resumeId: string;
      title: string;
      scores: ResumeScores;
      body: string;
      saved: boolean;
      saveError?: string;
    }
  | { status: "needs_selection"; resumes: { id: string; title: string }[] }
  | { status: "no_resumes" }
  | { status: "unreadable"; title: string; reason: string }
  | { status: "generation_failed"; title: string; reason: string };

// What match_job returns to the model AND to the result card. Neither the
// resume text nor the job description is here — follow-ups answer from `body`.
export type AgentMatchJobResult =
  | {
      status: "ok";
      jobId: string;
      jobTitle: string;
      company: string;
      resumeId: string;
      resumeTitle: string;
      scores: JobMatchScores;
      body: string;
      saved: boolean;
      saveError?: string;
    }
  | { status: "no_job" }
  | { status: "needs_selection"; resumes: { id: string; title: string }[] }
  | { status: "no_resumes" }
  | { status: "unreadable"; what: "job" | "resume"; title: string; reason: string }
  | { status: "generation_failed"; jobTitle: string; reason: string };

export type AgentCoverLetterVariant = {
  language: "en" | "uk";
  body: string;
  coverLetterId?: string;
  coverLetterTitle?: string;
};

// What generate_cover_letter returns to the model AND to the result card. The
// letter bodies are here so a follow-up ("make it shorter") answers from them;
// the resume text and the job description are not. Variants carries the full
// English + Ukrainian pair; top-level body/id/title mirror the English letter
// for persisted transcripts written before variants existed.
export type AgentCoverLetterResult =
  | {
      status: "ok";
      jobId: string;
      jobTitle: string;
      company: string;
      resumeId: string;
      resumeTitle: string;
      body: string;
      coverLetterId?: string;
      coverLetterTitle?: string;
      variants?: AgentCoverLetterVariant[];
      saved: boolean;
      saveError?: string;
    }
  | { status: "no_job" }
  | { status: "no_description"; jobTitle: string }
  | { status: "needs_selection"; resumes: { id: string; title: string }[] }
  | { status: "no_resumes" }
  | { status: "unreadable"; what: "job" | "resume"; title: string; reason: string }
  | { status: "generation_failed"; jobTitle: string; reason: string };

// What generate_cv returns to the model AND to the result card. The full
// resume text is not here — the card previews the structured sections, and
// follow-ups can answer from headline/summary/skills/experience.
export interface AgentCvExperiencePreview {
  title: string;
  company: string;
  period?: string;
  intro?: string;
  bullets: string[];
}

export type AgentCvResult =
  | {
      status: "ok";
      jobId: string;
      jobTitle: string;
      company: string;
      masterResumeId: string;
      masterResumeTitle: string;
      resumeId?: string;
      resumeTitle?: string;
      headline: string;
      summary: string;
      skills: string[];
      experience: AgentCvExperiencePreview[];
      saved: boolean;
      saveError?: string;
    }
  | { status: "no_job" }
  | { status: "no_description"; jobTitle: string }
  | { status: "needs_selection"; resumes: { id: string; title: string }[] }
  | { status: "no_resumes" }
  | { status: "unreadable"; what: "job" | "resume"; title: string; reason: string }
  | { status: "generation_failed"; jobTitle: string; reason: string };

// A note as the model and the result cards see it: plain text (HTML stored by
// TipTap is converted for the model), timestamps as ISO strings so the output
// is a plain JSON value on both sides of the wire.
export type AgentNote = {
  id: string;
  content: string;
  createdAt: string;
  updatedAt: string;
  edited: boolean;
};

export type AgentGetNotesResult =
  | {
      status: "ok";
      jobId: string;
      jobTitle: string;
      company: string;
      notes: AgentNote[];
    }
  | { status: "no_job" }
  | { status: "failed"; message: string };

export type AgentAddNoteResult =
  | {
      status: "ok";
      jobId: string;
      jobTitle: string;
      company: string;
      note: AgentNote;
    }
  | { status: "no_job" }
  | { status: "validation_error"; message: string }
  | { status: "failed"; message: string };

export type AgentUpdateNoteResult =
  | {
      status: "ok";
      jobId: string;
      jobTitle: string;
      company: string;
      note: AgentNote;
    }
  | { status: "no_job" }
  | {
      status: "not_found";
      jobId: string;
      jobTitle: string;
      company: string;
    }
  | { status: "validation_error"; message: string }
  | { status: "failed"; message: string };

// Tools that run their own generation and stream it as transient parts. The
// transcript and the provider both branch on this rather than on a chain of
// name comparisons that grows with every nested tool.
export const AGENT_NESTED_TOOLS = [
  "review_resume",
  "match_job",
  "generate_cover_letter",
  "generate_cv",
] as const;

export function isNestedTool(name: string): boolean {
  return (AGENT_NESTED_TOOLS as readonly string[]).includes(name);
}

// Tools that end the turn. The result card renders deterministically from
// structured fields, so a second generation just to narrate it is 10-30s of
// local inference for a sentence that could be wrong. A tool that runs its
// own generation MUST be listed here or a single turn can chain two of them
// and blow the turn timeout, discarding both.
// Approval-gated writes (add_job, add_note, update_note) share a stop rule:
// settled once written or waiting on approval, but not on a retryable failure.
export const AGENT_WRITE_TOOLS = [
  "add_job",
  "add_note",
  "update_note",
] as const;

export type AgentWriteToolName = (typeof AGENT_WRITE_TOOLS)[number];

export function isWriteTool(name: string): name is AgentWriteToolName {
  return (AGENT_WRITE_TOOLS as readonly string[]).includes(name);
}

export const AGENT_CHAT_TERMINAL_TOOLS = [
  ...AGENT_WRITE_TOOLS,
  ...AGENT_NESTED_TOOLS,
] as const;

// add_job is terminal once it has SETTLED — written, hit a duplicate, or
// asked for approval — not merely once it has been called. A call that cannot
// write skips approval and so fails inside the same step that made it, and
// hasToolCall would end the turn on the one step the model needs to retry in,
// leaving the user a red card and no answer.
//
// The note tools follow the same rule: waiting on their approval card or a
// successful save settles the step, while no_job / not_found / validation
// errors stay open so the model can answer or retry.
export function agentWriteSettled(
  toolName: AgentWriteToolName,
  step: {
    toolCalls?: readonly { toolName: string; invalid?: boolean }[];
    toolResults?: readonly { toolName: string; output?: unknown }[];
  },
): boolean {
  const call = step.toolCalls?.find((c) => c.toolName === toolName);
  if (!call) return false;
  // A call whose input failed the tool's own schema never reaches execute:
  // the SDK marks it invalid and emits a tool-error, so it produces no
  // tool-result and would otherwise read as a pending approval below. It is
  // the same retryable failure as a validationError, one layer up.
  if (call.invalid) return false;
  const result = step.toolResults?.find((r) => r.toolName === toolName);
  // No result yet means the call is waiting on the approval card, and nothing
  // more can happen this turn.
  if (!result) return true;
  if (toolName === "add_job") {
    return !(result.output as AgentAddJobResult | undefined)?.validationError;
  }
  return (result.output as { status?: string } | undefined)?.status === "ok";
}

export function addJobSettled(step: {
  toolCalls?: readonly { toolName: string; invalid?: boolean }[];
  toolResults?: readonly { toolName: string; output?: unknown }[];
}): boolean {
  return agentWriteSettled("add_job", step);
}
