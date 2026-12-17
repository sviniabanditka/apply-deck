"use client";
import { useCallback, useEffect, useState, useTransition } from "react";
import Link from "next/link";
import { FileUser } from "lucide-react";
import { listJobDocuments } from "@/actions/document.actions";
import {
  analyzeEmailSignal,
  applyEmailSignal,
} from "@/actions/signal.actions";
import { ApplicationDocumentData } from "@/models/document.model";
import { EmailSignal } from "@/models/signal.model";
import type { JobStageTypeRef } from "@/models/jobStage.model";
import type { Resume } from "@/models/profile.model";
import { STAGE_OUTCOMES } from "@/lib/constants";
import { toastError, toastSuccess } from "@/lib/toast";
import EmailScanPanel from "@/components/email/EmailScanPanel";
import { Button } from "../../ui/button";
import { Label } from "../../ui/label";
import { Textarea } from "../../ui/textarea";

interface JobDocumentsTabProps {
  jobId: string;
  resume?: Resume | null;
  stageTypes: JobStageTypeRef[];
  onStageApplied: () => void;
}

const JobDocumentsTab = ({
  jobId,
  resume,
  stageTypes,
  onStageApplied,
}: JobDocumentsTabProps) => {
  const [documents, setDocuments] = useState<ApplicationDocumentData[]>([]);
  const [emailText, setEmailText] = useState("");
  const [proposal, setProposal] = useState<EmailSignal | null>(null);
  const [stageTypeId, setStageTypeId] = useState("");
  const [notes, setNotes] = useState("");
  const [outcome, setOutcome] = useState("");
  const [isAnalyzing, startAnalyzing] = useTransition();
  const [isApplying, startApplying] = useTransition();

  const load = useCallback(async () => {
    const result = await listJobDocuments(jobId);
    if (result.success && result.data) setDocuments(result.data);
  }, [jobId]);

  useEffect(() => {
    void load();
  }, [load]);

  const onAnalyze = () => {
    startAnalyzing(async () => {
      const result = await analyzeEmailSignal({ jobId, emailText });
      if (result.success && result.data) {
        setProposal(result.data);
        setStageTypeId(result.data.stageTypeId ?? "");
        setNotes(result.data.summary);
        setOutcome(result.data.outcome ?? "");
      } else if (!result.success) {
        toastError(result.message);
      }
    });
  };

  const onApply = () => {
    if (!stageTypeId) {
      toastError("Pick the stage this email means.");
      return;
    }
    startApplying(async () => {
      const result = await applyEmailSignal({
        jobId,
        stageTypeId,
        notes: notes || undefined,
        outcome: outcome || undefined,
      });
      if (result.success) {
        toastSuccess("Stage added from the email.");
        setProposal(null);
        setEmailText("");
        onStageApplied();
      } else {
        toastError(result.message);
      }
    });
  };

  return (
    <div className="grid gap-6">
      <section className="grid gap-3">
        <h3 className="text-sm font-semibold">Documents for this job</h3>
        {resume?.id && (
          <div className="flex flex-wrap items-center gap-3 rounded-lg border bg-muted/20 p-3 text-sm">
            <FileUser className="h-4 w-4 shrink-0 text-muted-foreground" />
            <div className="min-w-0">
              <p className="font-medium">{resume.title}</p>
              <p className="text-xs text-muted-foreground">
                Tailored resume linked to this job
              </p>
            </div>
            <Button variant="outline" size="sm" className="ml-auto" asChild>
              <Link href={`/dashboard/profile/resume/${resume.id}`}>
                Open CV
              </Link>
            </Button>
          </div>
        )}
        {documents.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            {resume?.id
              ? "No generated CV or cover letter documents are linked to this job yet. Use Generate CV or Cover Letter above, or the "
              : "No CV or cover letter linked to this job yet. Use Generate CV or Cover Letter above, or the "}
            <Link href="/dashboard/documents" className="underline">
              Documents
            </Link>{" "}
            page.
          </p>
        ) : (
          <ul className="divide-y">
            {documents.map((document) => (
              <li
                key={document.id}
                className="flex flex-wrap items-center gap-3 py-2 text-sm"
              >
                <span className="rounded-full bg-muted px-2 py-0.5 text-xs">
                  {document.kind}
                </span>
                <span className="font-medium">{document.title}</span>
                <span className="text-muted-foreground">
                  v{document.version}
                </span>
                {typeof document.atsScore === "number" && (
                  <span className="text-muted-foreground">
                    ATS {document.atsScore}%
                  </span>
                )}
                <span className="ml-auto text-muted-foreground">
                  {new Date(document.createdAt).toLocaleDateString()}
                </span>
                <Link
                  href={`/dashboard/documents/${document.id}`}
                  className="underline"
                >
                  open
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="grid gap-3 border-t pt-4">
        <h3 className="text-sm font-semibold">Email signals</h3>
        <p className="text-sm text-muted-foreground">
          Paste an email about this application (invite, assessment, rejection,
          offer). The assistant proposes a stage; nothing is written until you
          approve it.
        </p>
        <Textarea
          className="min-h-[140px]"
          placeholder="Paste the email text here…"
          value={emailText}
          onChange={(event) => setEmailText(event.target.value)}
        />
        <div>
          <Button
            onClick={onAnalyze}
            disabled={isAnalyzing || emailText.trim().length < 20}
          >
            {isAnalyzing ? "Analyzing…" : "Analyze email"}
          </Button>
        </div>

        {proposal && (
          <div className="grid gap-3 rounded-md border p-4">
            <div className="flex flex-wrap items-center gap-2 text-sm">
              <span className="rounded-full bg-muted px-2 py-0.5 text-xs">
                {proposal.signal}
              </span>
              <span className="text-muted-foreground">
                confidence {Math.round(proposal.confidence * 100)}%
              </span>
            </div>
            <p className="text-sm">{proposal.summary}</p>

            <div className="grid gap-2 sm:max-w-sm">
              <Label htmlFor="signal-stage">Stage to add</Label>
              <select
                id="signal-stage"
                className="h-10 rounded-md border border-input bg-background px-3 text-sm"
                value={stageTypeId}
                onChange={(event) => setStageTypeId(event.target.value)}
              >
                <option value="">Choose a stage…</option>
                {stageTypes.map((stage) => (
                  <option key={stage.id} value={stage.id}>
                    {stage.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid gap-2 sm:max-w-sm">
              <Label htmlFor="signal-outcome">Outcome (optional)</Label>
              <select
                id="signal-outcome"
                className="h-10 rounded-md border border-input bg-background px-3 text-sm"
                value={outcome}
                onChange={(event) => setOutcome(event.target.value)}
              >
                <option value="">None</option>
                {STAGE_OUTCOMES.map((entry) => (
                  <option key={entry.value} value={entry.value}>
                    {entry.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid gap-2">
              <Label htmlFor="signal-notes">Notes</Label>
              <Textarea
                id="signal-notes"
                value={notes}
                onChange={(event) => setNotes(event.target.value)}
              />
            </div>

            <div>
              <Button onClick={onApply} disabled={isApplying}>
                {isApplying ? "Applying…" : "Approve and add stage"}
              </Button>
            </div>
          </div>
        )}
      </section>

      <section className="border-t pt-4">
        <EmailScanPanel
          jobId={jobId}
          stageTypes={stageTypes}
          onStageApplied={onStageApplied}
        />
      </section>
    </div>
  );
};

export default JobDocumentsTab;
