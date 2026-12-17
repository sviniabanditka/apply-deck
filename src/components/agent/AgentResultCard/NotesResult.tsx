"use client";

import Link from "next/link";
import { format } from "date-fns";
import type {
  AgentAddNoteResult,
  AgentGetNotesResult,
  AgentNote,
  AgentUpdateNoteResult,
} from "@/models/agent.model";

function jobLabel(title: string, company: string): string {
  return company ? `${title} at ${company}` : title;
}

function NoJobNote() {
  return (
    <p className="text-sm">
      Open the job you want to work with first — I can read and edit notes for
      the job you&apos;re viewing.
    </p>
  );
}

function NoteContent({ content }: { content: string }) {
  return (
    <p className="mt-1 whitespace-pre-wrap break-words rounded-sm border bg-muted/20 p-2 text-sm">
      {content}
    </p>
  );
}

function NoteMeta({ note }: { note: AgentNote }) {
  return (
    <div className="text-xs text-muted-foreground">
      {format(new Date(note.createdAt), "PPp")}
      {note.edited ? " · edited" : ""}
    </div>
  );
}

export function GetNotesResult({ output }: { output: AgentGetNotesResult }) {
  if (output.status === "no_job") return <NoJobNote />;
  if (output.status === "failed") {
    return <p className="text-sm">Could not read the notes — {output.message}</p>;
  }

  if (output.notes.length === 0) {
    return (
      <p className="text-sm">
        No notes on <strong>{jobLabel(output.jobTitle, output.company)}</strong>{" "}
        yet.
      </p>
    );
  }

  return (
    <div className="space-y-2 text-sm">
      <p>
        <strong>{output.notes.length}</strong>{" "}
        {output.notes.length === 1 ? "note" : "notes"} on{" "}
        <strong>{jobLabel(output.jobTitle, output.company)}</strong>:
      </p>
      <ol className="space-y-2">
        {output.notes.map((note) => (
          <li key={note.id} className="rounded-sm border p-2">
            <NoteMeta note={note} />
            <NoteContent content={note.content} />
          </li>
        ))}
      </ol>
    </div>
  );
}

export function AddNoteResult({ output }: { output: AgentAddNoteResult }) {
  if (output.status === "no_job") return <NoJobNote />;
  if (output.status === "validation_error" || output.status === "failed") {
    return <p className="text-sm">Could not add the note — {output.message}</p>;
  }

  return (
    <div className="text-sm">
      <p>
        Added a note to{" "}
        <strong>{jobLabel(output.jobTitle, output.company)}</strong>.
      </p>
      <NoteContent content={output.note.content} />
      <Link
        className="mt-1 inline-block text-xs underline"
        href={`/dashboard/myjobs/${output.jobId}`}
      >
        Open the job
      </Link>
    </div>
  );
}

export function UpdateNoteResult({ output }: { output: AgentUpdateNoteResult }) {
  if (output.status === "no_job") return <NoJobNote />;
  if (output.status === "not_found") {
    return (
      <p className="text-sm">
        That note was not found on{" "}
        <strong>{jobLabel(output.jobTitle, output.company)}</strong> — it may
        have been deleted. Ask me to read the notes again.
      </p>
    );
  }
  if (output.status === "validation_error" || output.status === "failed") {
    return (
      <p className="text-sm">Could not update the note — {output.message}</p>
    );
  }

  return (
    <div className="text-sm">
      <p>
        Updated a note on{" "}
        <strong>{jobLabel(output.jobTitle, output.company)}</strong>.
      </p>
      <NoteContent content={output.note.content} />
      <Link
        className="mt-1 inline-block text-xs underline"
        href={`/dashboard/myjobs/${output.jobId}`}
      >
        Open the job
      </Link>
    </div>
  );
}
