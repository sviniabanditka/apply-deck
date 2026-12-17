"use client";

import { getToolName, type ToolUIPart } from "ai";
import { AgentStatusRow } from "@/components/agent/AgentStatusRow";

// Confirmation renders null for these states, so this is not redundant with
// it. On a local 8B, deciding on a tool call is the longest phase of a turn.
export function AgentToolRunningCard({ part }: { part: ToolUIPart }) {
  const toolName = getToolName(part);
  const label =
    toolName === "add_job"
      ? "Preparing to add a job…"
      : toolName === "get_resume"
        ? "Reading your resume…"
        : toolName === "review_resume"
          ? "Reviewing your resume…"
          : toolName === "match_job"
            ? "Matching your resume to this job…"
            : toolName === "generate_cover_letter"
              ? "Writing your cover letter…"
              : toolName === "generate_cv"
                ? "Tailoring your CV to this job…"
              : toolName === "get_notes"
                ? "Reading this job's notes…"
                : toolName === "add_note"
                  ? "Preparing to add a note…"
                  : toolName === "update_note"
                    ? "Preparing to update the note…"
                    : "Working…";

  return <AgentStatusRow label={label} />;
}
