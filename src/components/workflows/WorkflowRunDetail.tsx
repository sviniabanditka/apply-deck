"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { getWorkflowRun } from "@/actions/workflow.actions";
import { WorkflowRunData } from "@/models/workflow.model";
import { toastError } from "@/lib/toast";
import { Button } from "../ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "../ui/card";
import Loading from "../Loading";

const WorkflowRunDetail = ({ runId }: { runId: string }) => {
  const [run, setRun] = useState<WorkflowRunData | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    getWorkflowRun(runId)
      .then((result) => {
        if (cancelled) return;
        if (result.success && result.data) setRun(result.data);
        else if (!result.success) toastError(result.message);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [runId]);

  if (loading) return <Loading />;
  if (!run) {
    return (
      <Card>
        <CardContent className="pt-6 text-sm text-muted-foreground">
          This run could not be loaded.
        </CardContent>
      </Card>
    );
  }

  const output = run.output as Record<string, unknown> | null;

  return (
    <div className="grid gap-4">
      <Card>
        <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2">
          <CardTitle>{run.workflow}</CardTitle>
          <Button variant="outline" asChild>
            <Link href="/dashboard/workflows">Back</Link>
          </Button>
        </CardHeader>
        <CardContent className="grid gap-2 text-sm">
          <p>
            <span className="text-muted-foreground">Status:</span> {run.status}
          </p>
          <p>
            <span className="text-muted-foreground">Runtime:</span> {run.runtime}
            {run.model ? ` · ${run.model}` : ""}
          </p>
          <p>
            <span className="text-muted-foreground">Started:</span>{" "}
            {new Date(run.startedAt).toLocaleString()}
          </p>
          {run.completedAt && (
            <p>
              <span className="text-muted-foreground">Finished:</span>{" "}
              {new Date(run.completedAt).toLocaleString()}
            </p>
          )}
          {run.error && <p className="text-red-600">{run.error}</p>}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Input</CardTitle>
        </CardHeader>
        <CardContent>
          <pre className="overflow-auto rounded-md bg-muted p-4 text-xs">
            {JSON.stringify(run.input, null, 2)}
          </pre>
        </CardContent>
      </Card>

      {output && (
        <Card>
          <CardHeader>
            <CardTitle>Result</CardTitle>
          </CardHeader>
          <CardContent>
            <pre className="overflow-auto rounded-md bg-muted p-4 text-xs">
              {JSON.stringify(output, null, 2)}
            </pre>
          </CardContent>
        </Card>
      )}

      {run.log && (
        <Card>
          <CardHeader>
            <CardTitle>Raw model output</CardTitle>
          </CardHeader>
          <CardContent>
            <pre className="max-h-[420px] overflow-auto whitespace-pre-wrap rounded-md bg-muted p-4 text-xs">
              {run.log}
            </pre>
          </CardContent>
        </Card>
      )}
    </div>
  );
};

export default WorkflowRunDetail;
