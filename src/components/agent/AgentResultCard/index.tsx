"use client";

import { getToolName, type ToolUIPart } from "ai";
import { AddJobResult } from "./AddJobResult";
import { GetResumeResult } from "./GetResumeResult";
import { ReviewResumeResult } from "./ReviewResumeResult";
import { MatchJobResult } from "./MatchJobResult";
import { CoverLetterResult } from "./CoverLetterResult";
import { CvResult } from "./CvResult";
import {
  AddNoteResult,
  GetNotesResult,
  UpdateNoteResult,
} from "./NotesResult";
import type {
  AgentAddJobResult,
  AgentAddNoteResult,
  AgentCoverLetterResult,
  AgentCvResult,
  AgentGetNotesResult,
  AgentGetResumeResult,
  AgentMatchJobResult,
  AgentReviewResumeResult,
  AgentUpdateNoteResult,
} from "@/models/agent.model";

export function AgentResultCard({ part }: { part: ToolUIPart }) {
  if (part.state === "output-denied") {
    return (
      <div className="rounded-sm border p-3 text-sm text-muted-foreground">
        Cancelled — nothing was saved.
      </div>
    );
  }

  if (part.state === "output-error") {
    return (
      <div className="rounded-sm border p-3 text-sm">
        That could not be completed. Try asking again.
      </div>
    );
  }

  if (part.state !== "output-available") return null;

  const toolName = getToolName(part);
  const body =
    toolName === "add_job" ? (
      <AddJobResult
        output={part.output as AgentAddJobResult}
        input={(part.input ?? {}) as Record<string, unknown>}
      />
    ) : toolName === "get_resume" ? (
      <GetResumeResult output={part.output as AgentGetResumeResult} />
    ) : toolName === "review_resume" ? (
      <ReviewResumeResult output={part.output as AgentReviewResumeResult} />
    ) : toolName === "match_job" ? (
      <MatchJobResult output={part.output as AgentMatchJobResult} />
    ) : toolName === "generate_cover_letter" ? (
      <CoverLetterResult output={part.output as AgentCoverLetterResult} />
    ) : toolName === "generate_cv" ? (
      <CvResult output={part.output as AgentCvResult} />
    ) : toolName === "get_notes" ? (
      <GetNotesResult output={part.output as AgentGetNotesResult} />
    ) : toolName === "add_note" ? (
      <AddNoteResult output={part.output as AgentAddNoteResult} />
    ) : toolName === "update_note" ? (
      <UpdateNoteResult output={part.output as AgentUpdateNoteResult} />
    ) : null;

  return <div className="rounded-sm border p-3">{body}</div>;
}
