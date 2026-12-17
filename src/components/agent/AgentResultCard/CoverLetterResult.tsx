"use client";

import Link from "next/link";
import { AgentMarkdown } from "@/components/agent/AgentMarkdown";
import { NoResumesNotice } from "@/components/agent/AgentResultCard/NoResumesNotice";
import { ResumeSelectionPrompt } from "@/components/agent/AgentResultCard/ResumeSelectionPrompt";
import type {
  AgentCoverLetterResult,
  AgentCoverLetterVariant,
} from "@/models/agent.model";

function variantLabel(language: string): string {
  return language === "uk" ? "Українська" : "English";
}

// The letters come from the tool output, not from the streamed text: the
// stream is a progress indicator for the English letter and the output is what
// was saved (both language variants).
export function CoverLetterResult({ output }: { output: AgentCoverLetterResult }) {
  if (output.status === "no_job") {
    return (
      <p className="text-sm">
        Open the job you want a letter for first — I write for the job
        you&apos;re looking at.
      </p>
    );
  }

  if (output.status === "no_description") {
    return (
      <p className="text-sm">
        <strong>{output.jobTitle}</strong> has no real description yet. Add the
        posting and I can write a letter from it.
      </p>
    );
  }

  if (output.status === "no_resumes") {
    return <NoResumesNotice />;
  }

  if (output.status === "needs_selection") {
    return (
      <ResumeSelectionPrompt
        prompt="Which resume should the letter draw on?"
        resumes={output.resumes}
        messageFor={(title) =>
          `Write a cover letter for this job using my resume "${title}"`
        }
      />
    );
  }

  if (output.status === "unreadable") {
    return (
      <p className="text-sm">
        Couldn&apos;t read <strong>{output.title}</strong> — {output.reason}
      </p>
    );
  }

  if (output.status === "generation_failed") {
    return (
      <p className="text-sm">
        Couldn&apos;t write a letter for <strong>{output.jobTitle}</strong> —{" "}
        {output.reason}
      </p>
    );
  }

  // Persisted results from before pairs existed have body/id/title at the
  // top level and no variants array; render them as a single English letter.
  const variants: AgentCoverLetterVariant[] =
    output.variants && output.variants.length > 0
      ? output.variants
      : [
          {
            language: "en",
            body: output.body,
            coverLetterId: output.coverLetterId,
            coverLetterTitle: output.coverLetterTitle,
          },
        ];

  return (
    <div className="space-y-4 text-sm">
      {variants.map((variant) => (
        <div key={variant.language + (variant.coverLetterId ?? "")} className="space-y-1">
          <div className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
            {variantLabel(variant.language)}
          </div>
          <AgentMarkdown text={variant.body} />
          {output.saved && variant.coverLetterTitle && (
            <p className="text-xs text-muted-foreground">
              Saved as “{variant.coverLetterTitle}”
            </p>
          )}
        </div>
      ))}
      <p className="text-xs text-muted-foreground">
        {output.jobTitle}
        {output.company ? ` at ${output.company}` : ""} · drawn from{" "}
        {output.resumeTitle}
      </p>
      {output.saved ? (
        <p className="text-xs text-muted-foreground">
          Saved to the job and to your documents —{" "}
          <Link href="/dashboard/profile" className="underline">
            edit or export in Profile → Documents
          </Link>
        </p>
      ) : (
        <p className="text-xs text-muted-foreground">
          Letters not saved — {output.saveError}
        </p>
      )}
    </div>
  );
}
