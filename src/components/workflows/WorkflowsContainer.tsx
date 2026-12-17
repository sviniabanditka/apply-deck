"use client";
import { useCallback, useEffect, useState, useTransition } from "react";
import Link from "next/link";
import { listWorkflowRuns, runWorkflow } from "@/actions/workflow.actions";
import { WorkflowRunData } from "@/models/workflow.model";
import AgentRuntimeSettingsPanel from "@/components/settings/AgentRuntimeSettings";
import { toastError, toastSuccess } from "@/lib/toast";
import { Button } from "../ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "../ui/card";
import { Input } from "../ui/input";
import { Label } from "../ui/label";
import { Textarea } from "../ui/textarea";
import Loading from "../Loading";

const statusClass = (status: string) =>
  status === "completed"
    ? "text-emerald-600"
    : status === "failed"
      ? "text-red-600"
      : "text-amber-600";

const RunSummary = ({ run }: { run: WorkflowRunData }) => {
  const output = run.output as
    | {
        score?: number;
        recommendation?: string;
        summary?: string;
        strengths?: string[];
        gaps?: string[];
      }
    | null;

  return (
    <div className="rounded-md border p-4">
      <div className="flex flex-wrap items-center gap-3">
        <span className={`text-sm font-medium ${statusClass(run.status)}`}>
          {run.status}
        </span>
        {typeof output?.score === "number" && (
          <span className="text-2xl font-bold">{output.score}/100</span>
        )}
        {output?.recommendation && (
          <span className="rounded-full bg-muted px-2 py-0.5 text-xs">
            {output.recommendation}
          </span>
        )}
        {run.model && (
          <span className="text-xs text-muted-foreground">{run.model}</span>
        )}
        <Link
          href={`/dashboard/workflows/${run.id}`}
          className="ml-auto text-sm underline"
        >
          details
        </Link>
      </div>
      {output?.summary && <p className="mt-3 text-sm">{output.summary}</p>}
      <div className="mt-3 grid gap-4 sm:grid-cols-2">
        {output?.strengths && output.strengths.length > 0 && (
          <div>
            <p className="text-xs font-semibold uppercase text-muted-foreground">
              Strengths
            </p>
            <ul className="mt-1 list-disc pl-4 text-sm">
              {output.strengths.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </div>
        )}
        {output?.gaps && output.gaps.length > 0 && (
          <div>
            <p className="text-xs font-semibold uppercase text-muted-foreground">
              Gaps
            </p>
            <ul className="mt-1 list-disc pl-4 text-sm">
              {output.gaps.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </div>
        )}
      </div>
      {run.error && <p className="mt-3 text-sm text-red-600">{run.error}</p>}
    </div>
  );
};

const WorkflowsContainer = () => {
  const [runs, setRuns] = useState<WorkflowRunData[]>([]);
  const [loading, setLoading] = useState(true);
  const [lastRun, setLastRun] = useState<WorkflowRunData | null>(null);

  const [jobTitle, setJobTitle] = useState("");
  const [company, setCompany] = useState("");
  const [jobDescription, setJobDescription] = useState("");

  const [isRunning, startRunning] = useTransition();

  const loadRuns = useCallback(async () => {
    const result = await listWorkflowRuns();
    if (result.success && result.data) setRuns(result.data);
    else if (!result.success) toastError(result.message);
  }, []);

  useEffect(() => {
    let cancelled = false;
    listWorkflowRuns()
      .then((runsResult) => {
        if (cancelled) return;
        if (runsResult.success && runsResult.data) setRuns(runsResult.data);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const onRun = () => {
    startRunning(async () => {
      const result = await runWorkflow({
        workflow: "fit-evaluation",
        input: { jobTitle, company, jobDescription },
      });
      if (result.success && result.data) {
        setLastRun(result.data);
        toastSuccess("Workflow finished.");
        await loadRuns();
      } else if (!result.success) {
        toastError(result.message);
        await loadRuns();
      }
    });
  };

  if (loading) return <Loading />;

  return (
    <div className="grid gap-4">
      <AgentRuntimeSettingsPanel />

      <Card>
        <CardHeader>
          <CardTitle>Run: job fit evaluation</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="grid gap-2">
              <Label htmlFor="jobTitle">Job title</Label>
              <Input
                id="jobTitle"
                value={jobTitle}
                onChange={(event) => setJobTitle(event.target.value)}
              />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="company">Company</Label>
              <Input
                id="company"
                value={company}
                onChange={(event) => setCompany(event.target.value)}
              />
            </div>
          </div>
          <div className="grid gap-2">
            <Label htmlFor="jobDescription">Job posting</Label>
            <Textarea
              id="jobDescription"
              className="min-h-[220px]"
              placeholder="Paste the full posting here…"
              value={jobDescription}
              onChange={(event) => setJobDescription(event.target.value)}
            />
          </div>
          <div>
            <Button
              onClick={onRun}
              disabled={isRunning || jobDescription.trim().length < 50}
            >
              {isRunning ? "Running…" : "Run evaluation"}
            </Button>
          </div>
          {lastRun && <RunSummary run={lastRun} />}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Recent runs</CardTitle>
        </CardHeader>
        <CardContent>
          {runs.length === 0 ? (
            <p className="text-sm text-muted-foreground">No runs yet.</p>
          ) : (
            <ul className="divide-y">
              {runs.map((run) => (
                <li
                  key={run.id}
                  className="flex flex-wrap items-center gap-3 py-2 text-sm"
                >
                  <span className="font-medium">{run.workflow}</span>
                  <span className={statusClass(run.status)}>{run.status}</span>
                  <span className="text-muted-foreground">{run.runtime}</span>
                  {run.model && (
                    <span className="text-muted-foreground">{run.model}</span>
                  )}
                  <span className="ml-auto text-muted-foreground">
                    {new Date(run.startedAt).toLocaleString()}
                  </span>
                  <Link
                    href={`/dashboard/workflows/${run.id}`}
                    className="underline"
                  >
                    open
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
};

export default WorkflowsContainer;
