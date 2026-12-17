"use client";

import { format } from "date-fns";
import Link from "next/link";
import { ExternalLink, FileText, Sparkles } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { CircularScore } from "@/components/CircularScore";
import { StatusBadge } from "@/components/StatusBadge";
import { DownloadFileButton } from "@/components/profile/DownloadFileButton";
import { BADGE_COLORS, getJobStatusBadgeColor } from "@/lib/badge-colors";
import { cn, formatUrl } from "@/lib/utils";
import type { JobMatchData } from "@/models/ai.schemas";
import {
  JobResponse,
  JobStatus,
  getJobTypeLabel,
  getWorkplaceTypeLabel,
} from "@/models/job.model";

type JobSummaryCardProps = {
  job: JobResponse;
  currentStatus: JobStatus;
  matchData: JobMatchData | null;
};

const LABEL_CLASS =
  "text-[11px] font-semibold uppercase tracking-wider text-muted-foreground";

export function JobSummaryCard({
  job,
  currentStatus,
  matchData,
}: JobSummaryCardProps) {
  const expired =
    job.dueDate &&
    new Date() > new Date(job.dueDate) &&
    currentStatus?.value === "draft";

  return (
    <Card className="overflow-hidden">
      <CardContent className="p-0">
        <div className="grid gap-px bg-border/60 sm:grid-cols-2 xl:grid-cols-4">
          <div className="bg-card p-4 sm:p-5">
            <p className={LABEL_CLASS}>Status</p>
            <div className="mt-1.5 flex flex-wrap items-center gap-2">
              {expired ? (
                <StatusBadge label="Expired" color="amber" />
              ) : (
                <StatusBadge
                  label={currentStatus?.label ?? ""}
                  color={getJobStatusBadgeColor(currentStatus?.value ?? "")}
                />
              )}
            </div>
          </div>
          <div className="bg-card p-4 sm:p-5">
            <p className={LABEL_CLASS}>AI Match</p>
            {job.matchScore != null && matchData?.analyzed !== false ? (
              <div className="mt-1.5 flex flex-wrap items-center gap-2">
                <CircularScore score={job.matchScore} size="sm" />
                {matchData?.recommendation && (
                  <Badge variant="outline" className="capitalize">
                    {matchData.recommendation}
                  </Badge>
                )}
              </div>
            ) : (
              <p className="mt-1.5 text-sm font-medium text-muted-foreground">
                Not matched
              </p>
            )}
          </div>
          <div className="bg-card p-4 sm:p-5">
            <p className={LABEL_CLASS}>Salary Range</p>
            <p className="mt-1.5 text-base font-semibold">
              {job.salaryRange || "—"}
            </p>
          </div>
          <div className="bg-card p-4 sm:p-5">
            <p className={LABEL_CLASS}>Job Type</p>
            <p className="mt-1.5 text-sm font-semibold">
              {getJobTypeLabel(job.jobType)}
              {job.workplaceType &&
                ` · ${getWorkplaceTypeLabel(job.workplaceType)}`}
            </p>
          </div>
        </div>

        <div className="grid gap-4 border-t bg-muted/15 px-4 py-4 sm:grid-cols-2 sm:px-5 xl:grid-cols-4">
          <div>
            <p className={LABEL_CLASS}>Applied</p>
            <p className="mt-1 text-sm font-medium">
              {job.appliedDate
                ? format(new Date(job.appliedDate), "PP")
                : job.applied
                  ? "Yes, no date"
                  : "Not applied"}
            </p>
          </div>
          <div>
            <p className={LABEL_CLASS}>Source</p>
            <p className="mt-1 text-sm font-medium">
              {job.JobSource?.label ?? "—"}
            </p>
          </div>
          <div>
            <p className={LABEL_CLASS}>Resume</p>
            <div className="mt-1 text-sm font-medium">
              {job.Resume?.File?.filePath ? (
                DownloadFileButton(
                  job.Resume.id!,
                  job.Resume.File.filePath,
                  job.Resume.title,
                  job.Resume.File.fileName,
                )
              ) : job.Resume?.id ? (
                <Link
                  href={`/dashboard/profile/resume/${job.Resume.id}`}
                  className="flex items-center gap-1 hover:underline"
                >
                  <FileText className="h-4 w-4" />
                  {job.Resume.title}
                </Link>
              ) : (
                <span className="text-muted-foreground">—</span>
              )}
            </div>
          </div>
          <div>
            <p className={LABEL_CLASS}>Added</p>
            <div className="mt-1 flex flex-wrap items-center gap-2 text-sm font-medium">
              <span>
                {job.createdAt ? format(new Date(job.createdAt), "PP") : "—"}
              </span>
              {job.createdVia && (
                <Badge
                  variant="outline"
                  className={cn("gap-1 font-normal", BADGE_COLORS.violet)}
                >
                  <Sparkles className="h-3 w-3" />
                  via {job.createdVia}
                </Badge>
              )}
            </div>
          </div>
        </div>

        {(job.jobUrl || (job.tags && job.tags.length > 0)) && (
          <div className="flex flex-wrap items-center gap-3 border-t px-4 py-3 sm:px-5">
            {job.jobUrl && (
              <a
                href={formatUrl(job.jobUrl)}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex max-w-full items-center gap-1.5 rounded-md border bg-background px-2.5 py-1.5 text-xs font-medium text-foreground/80 shadow-xs transition-colors hover:bg-accent hover:text-foreground"
              >
                <ExternalLink className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate">{job.jobUrl}</span>
              </a>
            )}
            {job.tags && job.tags.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5 sm:ml-auto">
                {job.tags.map((tag) => (
                  <Badge
                    key={tag.id}
                    variant="secondary"
                    className="rounded-md font-medium"
                  >
                    {tag.label}
                  </Badge>
                ))}
              </div>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
