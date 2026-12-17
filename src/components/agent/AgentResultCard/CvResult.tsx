"use client";

import Link from "next/link";
import { NoResumesNotice } from "@/components/agent/AgentResultCard/NoResumesNotice";
import { ResumeSelectionPrompt } from "@/components/agent/AgentResultCard/ResumeSelectionPrompt";
import type { AgentCvResult } from "@/models/agent.model";

// The preview comes from the structured tool output, not from streamed text:
// the tool generates JSON mapped onto Resume sections and saves it as a new
// resume linked to the job.
export function CvResult({ output }: { output: AgentCvResult }) {
  if (output.status === "no_job") {
    return (
      <p className="text-sm">
        Open the job you want a CV for first — I tailor the CV for the job
        you&apos;re looking at.
      </p>
    );
  }

  if (output.status === "no_description") {
    return (
      <p className="text-sm">
        <strong>{output.jobTitle}</strong> has no real description yet. Add the
        posting and I can tailor a CV from it.
      </p>
    );
  }

  if (output.status === "no_resumes") {
    return <NoResumesNotice />;
  }

  if (output.status === "needs_selection") {
    return (
      <ResumeSelectionPrompt
        prompt="Which resume should I tailor from?"
        resumes={output.resumes}
        messageFor={(title) =>
          `Tailor my CV for this job using my resume "${title}"`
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
        Couldn&apos;t tailor a CV for <strong>{output.jobTitle}</strong> —{" "}
        {output.reason}
      </p>
    );
  }

  return (
    <div className="space-y-4 text-sm">
      <div>
        <div className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
          Tailored CV
        </div>
        <p className="mt-1 font-medium">{output.headline}</p>
        <p className="mt-1 text-muted-foreground">{output.summary}</p>
      </div>

      {output.skills.length > 0 && (
        <p className="text-xs">
          <span className="font-medium">Skills: </span>
          <span className="text-muted-foreground">
            {output.skills.join(" · ")}
          </span>
        </p>
      )}

      {output.experience.length > 0 && (
        <div className="space-y-3">
          {output.experience.map((role, index) => (
            <div key={index} className="space-y-1">
              <p className="text-xs font-medium">
                {role.title}
                {role.company ? ` · ${role.company}` : ""}
              </p>
              {role.period && (
                <p className="text-[11px] text-muted-foreground">
                  {role.period}
                </p>
              )}
              {role.intro && <p className="text-xs">{role.intro}</p>}
              {role.bullets.length > 0 && (
                <ul className="list-disc space-y-0.5 pl-4 text-xs">
                  {role.bullets.map((bullet, bulletIndex) => (
                    <li key={bulletIndex}>{bullet}</li>
                  ))}
                </ul>
              )}
            </div>
          ))}
        </div>
      )}

      <p className="text-xs text-muted-foreground">
        {output.jobTitle}
        {output.company ? ` at ${output.company}` : ""} · tailored from{" "}
        {output.masterResumeTitle}
      </p>
      {output.saved && output.resumeId ? (
        <p className="text-xs text-muted-foreground">
          Saved as “{output.resumeTitle}” and linked to this job —{" "}
          <Link
            href={`/dashboard/profile/resume/${output.resumeId}`}
            className="underline"
          >
            open the CV
          </Link>
        </p>
      ) : (
        <p className="text-xs text-muted-foreground">
          CV not saved — {output.saveError}
        </p>
      )}
    </div>
  );
}
