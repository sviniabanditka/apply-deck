"use client";
import { useCallback, useEffect, useState, useTransition } from "react";
import Link from "next/link";
import {
  generateApplicationDocument,
  listApplicationDocuments,
} from "@/actions/document.actions";
import { getJobsList } from "@/actions/job.actions";
import { ApplicationDocumentData } from "@/models/document.model";
import { toastError, toastSuccess } from "@/lib/toast";
import { Button } from "../ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "../ui/card";
import { Input } from "../ui/input";
import { Label } from "../ui/label";
import { Textarea } from "../ui/textarea";
import Loading from "../Loading";

const DocumentsContainer = () => {
  const [documents, setDocuments] = useState<ApplicationDocumentData[]>([]);
  const [jobs, setJobs] = useState<{ id: string; label: string }[]>([]);
  const [jobId, setJobId] = useState("");
  const [kind, setKind] = useState<"cv" | "cover-letter">("cv");
  const [jobTitle, setJobTitle] = useState("");
  const [company, setCompany] = useState("");
  const [jobDescription, setJobDescription] = useState("");
  const [loading, setLoading] = useState(true);
  const [isGenerating, startGenerating] = useTransition();

  const load = useCallback(async () => {
    const result = await listApplicationDocuments();
    if (result.success && result.data) setDocuments(result.data);
    else if (!result.success) toastError(result.message);
  }, []);

  useEffect(() => {
    load().finally(() => setLoading(false));
    getJobsList(1, 100).then((result: any) => {
      if (result?.success) {
        setJobs(
          (result.data ?? []).map((job: any) => ({
            id: job.id,
            label: `${job.JobTitle?.label ?? "Job"}${
              job.Company?.label ? ` · ${job.Company.label}` : ""
            }`,
          })),
        );
      }
    });
  }, [load]);

  const onGenerate = () => {
    startGenerating(async () => {
      const result = await generateApplicationDocument({
        kind,
        jobTitle,
        company,
        jobDescription,
        jobId: jobId || undefined,
      });
      if (result.success) {
        toastSuccess("Document generated.");
        setJobDescription("");
        await load();
      } else {
        toastError(result.message);
      }
    });
  };

  if (loading) return <Loading />;

  return (
    <div className="grid gap-4">
      <Card>
        <CardHeader>
          <CardTitle>Generate a document</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-4">
          <div className="grid gap-2 sm:max-w-xs">
            <Label htmlFor="kind">Document</Label>
            <select
              id="kind"
              className="h-10 rounded-md border border-input bg-background px-3 text-sm"
              value={kind}
              onChange={(event) =>
                setKind(event.target.value as "cv" | "cover-letter")
              }
            >
              <option value="cv">CV</option>
              <option value="cover-letter">Cover letter</option>
            </select>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="grid gap-2">
              <Label htmlFor="docJob">Link to a job (optional)</Label>
              <select
                id="docJob"
                className="h-10 rounded-md border border-input bg-background px-3 text-sm"
                value={jobId}
                onChange={(event) => setJobId(event.target.value)}
              >
                <option value="">No job</option>
                {jobs.map((job) => (
                  <option key={job.id} value={job.id}>
                    {job.label}
                  </option>
                ))}
              </select>
            </div>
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
              onClick={onGenerate}
              disabled={isGenerating || jobDescription.trim().length < 50}
            >
              {isGenerating ? "Generating…" : "Generate"}
            </Button>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Documents</CardTitle>
        </CardHeader>
        <CardContent>
          {documents.length === 0 ? (
            <p className="text-sm text-muted-foreground">Nothing generated yet.</p>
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
                    {new Date(document.createdAt).toLocaleString()}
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
        </CardContent>
      </Card>
    </div>
  );
};

export default DocumentsContainer;
