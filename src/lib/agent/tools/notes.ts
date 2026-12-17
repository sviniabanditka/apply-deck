import { tool } from "ai";
import prisma from "@/lib/db";
import { AGENT_TOOL_DESCRIPTIONS } from "@/lib/agent/prompt";
import { resolveJobForAgent } from "@/lib/agent/jobLookup";
import { noteHtmlToText, noteMarkdownToHtml } from "@/lib/agent/noteContent";
import { log } from "@/lib/telemetry";
import {
  AgentAddNoteSchema,
  AgentGetNotesSchema,
  AgentUpdateNoteSchema,
} from "@/models/agent.schema";
import type {
  AgentAddNoteResult,
  AgentGetNotesResult,
  AgentNote,
  AgentUpdateNoteResult,
} from "@/models/agent.model";

// userId and pageJobId are captured from the route's authenticated session and
// page context. Anything with those names inside the model's input is ignored
// — the same IDOR boundary as add_job, match_job and generate_cover_letter.
export type NoteToolContext = {
  userId: string;
  pageJobId?: string;
};

type NoteRow = {
  id: string;
  content: string;
  createdAt: Date;
  updatedAt: Date;
};

type JobCopy = {
  id: string;
  JobTitle?: { label?: string | null } | null;
  Company?: { label?: string | null } | null;
};

function jobIdentity(job: JobCopy) {
  return {
    jobId: job.id,
    jobTitle: job.JobTitle?.label ?? "this job",
    company: job.Company?.label ?? "",
  };
}

// The UI stores notes as TipTap HTML and the model reads/edits plain text, so
// convert at the tool boundary: HTML -> plain text on the way out, markdown /
// plain text -> escaped HTML on the way in.
function toAgentNote(note: NoteRow): AgentNote {
  return {
    id: note.id,
    content: noteHtmlToText(note.content),
    createdAt: note.createdAt.toISOString(),
    updatedAt: note.updatedAt.toISOString(),
    edited: note.updatedAt.getTime() - note.createdAt.getTime() > 1000,
  };
}

function validationMessage(error: {
  issues: ReadonlyArray<{ path: readonly PropertyKey[]; message: string }>;
}): string {
  return error.issues
    .map((issue) => `${issue.path.map(String).join(".") || "input"}: ${issue.message}`)
    .join("; ");
}

export function buildGetNotesTool({ userId, pageJobId }: NoteToolContext) {
  return tool({
    description: AGENT_TOOL_DESCRIPTIONS.get_notes,
    inputSchema: AgentGetNotesSchema,
    execute: async (): Promise<AgentGetNotesResult> => {
      const jobLookup = await resolveJobForAgent(userId, pageJobId);
      if (jobLookup.status === "no_job") return { status: "no_job" };

      const job = jobLookup.job as unknown as JobCopy;
      try {
        const notes = await prisma.note.findMany({
          where: { jobId: job.id, userId },
          orderBy: { createdAt: "desc" },
        });
        return {
          status: "ok",
          ...jobIdentity(job),
          notes: notes.map(toAgentNote),
        };
      } catch (error) {
        log.error("[agent-chat] get_notes failed", { error: String(error) });
        return {
          status: "failed",
          message: "Reading the notes failed. Try again in a moment.",
        };
      }
    },
  });
}

export function buildAddNoteTool({ userId, pageJobId }: NoteToolContext) {
  return tool({
    description: AGENT_TOOL_DESCRIPTIONS.add_note,
    inputSchema: AgentAddNoteSchema,
    // A write must always pass through the approval card first.
    needsApproval: () => true,
    execute: async (raw): Promise<AgentAddNoteResult> => {
      const parsed = AgentAddNoteSchema.safeParse(raw);
      if (!parsed.success) {
        return {
          status: "validation_error",
          message: validationMessage(parsed.error),
        };
      }
      const text = parsed.data.content.trim();
      if (!text) {
        return {
          status: "validation_error",
          message: "Note content cannot be empty.",
        };
      }

      const jobLookup = await resolveJobForAgent(userId, pageJobId);
      if (jobLookup.status === "no_job") return { status: "no_job" };

      const job = jobLookup.job as unknown as JobCopy;
      try {
        const note = await prisma.note.create({
          data: {
            jobId: job.id,
            userId,
            content: noteMarkdownToHtml(text),
          },
        });
        return {
          status: "ok",
          ...jobIdentity(job),
          note: toAgentNote(note),
        };
      } catch (error) {
        log.error("[agent-chat] add_note failed", { error: String(error) });
        return {
          status: "failed",
          message:
            "Saving the note failed. Try again, or add it from the job's Notes tab.",
        };
      }
    },
  });
}

export function buildUpdateNoteTool({ userId, pageJobId }: NoteToolContext) {
  return tool({
    description: AGENT_TOOL_DESCRIPTIONS.update_note,
    inputSchema: AgentUpdateNoteSchema,
    needsApproval: () => true,
    execute: async (raw): Promise<AgentUpdateNoteResult> => {
      const parsed = AgentUpdateNoteSchema.safeParse(raw);
      if (!parsed.success) {
        return {
          status: "validation_error",
          message: validationMessage(parsed.error),
        };
      }
      const noteId = parsed.data.noteId.trim();
      const text = parsed.data.content.trim();
      if (!noteId) {
        return {
          status: "validation_error",
          message:
            "noteId is required. Call get_notes first and pass the id of the note to edit.",
        };
      }
      if (!text) {
        return {
          status: "validation_error",
          message: "Note content cannot be empty.",
        };
      }

      const jobLookup = await resolveJobForAgent(userId, pageJobId);
      if (jobLookup.status === "no_job") return { status: "no_job" };

      const job = jobLookup.job as unknown as JobCopy;
      const identity = jobIdentity(job);
      try {
        // The note id may come from the model, so ownership is checked here:
        // it must belong to the session user AND the job the user is viewing.
        const existing = await prisma.note.findFirst({
          where: { id: noteId, jobId: job.id, userId },
          select: { id: true },
        });
        if (!existing) {
          return { status: "not_found", ...identity };
        }
        const note = await prisma.note.update({
          where: { id: existing.id },
          data: { content: noteMarkdownToHtml(text) },
        });
        return {
          status: "ok",
          ...identity,
          note: toAgentNote(note),
        };
      } catch (error) {
        log.error("[agent-chat] update_note failed", { error: String(error) });
        return {
          status: "failed",
          message:
            "Updating the note failed. Try again, or edit it from the job's Notes tab.",
        };
      }
    },
  });
}
