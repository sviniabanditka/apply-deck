"use client";
import {
  Calendar,
  DollarSign,
  Globe,
  MapPin,
  Pencil,
  StickyNote,
  Trash,
} from "lucide-react";
import { format } from "date-fns";
import Link from "next/link";
import { Badge } from "../ui/badge";
import { Button } from "../ui/button";
import { CircularScore } from "@/components/CircularScore";
import {
  JobResponse,
  JobStatus,
  getJobTypeLabel,
  getWorkplaceTypeLabel,
} from "@/models/job.model";
import { JobStatusBadge } from "./JobStatusBadge";
import { JobActionsMenu } from "./JobActionsMenu";
import { MatchJobButton } from "./MatchJobButton";
import { CompanyLogo } from "./CompanyLogo";
import { SelectionCheckbox } from "./SelectionCheckbox";

type JobCardProps = {
  job: JobResponse;
  jobStatuses: JobStatus[];
  editJob: (id: string) => void;
  onChangeJobStatus: (id: string, status: JobStatus) => void;
  onAddNote: (jobId: string) => void;
  onDeleteJob: (jobId: string) => void;
  selected?: boolean;
  onToggleSelected?: (id: string) => void;
};

export function JobCard({
  job,
  jobStatuses,
  editJob,
  onChangeJobStatus,
  onAddNote,
  onDeleteJob,
  selected = false,
  onToggleSelected,
}: JobCardProps) {
  const notesCount = job._count?.Notes ?? 0;
  const meta = [
    getJobTypeLabel(job.jobType),
    job.workplaceType ? getWorkplaceTypeLabel(job.workplaceType) : null,
  ].filter(Boolean);

  return (
    <article
      className={
        selected
          ? "group flex flex-col gap-3 rounded-xl border border-primary/60 bg-card p-4 shadow-xs ring-2 ring-primary/15 transition-shadow"
          : "group flex flex-col gap-3 rounded-xl border bg-card p-4 shadow-xs transition-all hover:border-primary/25 hover:shadow-md"
      }
    >
      <div className="flex items-start gap-3">
        {onToggleSelected && (
          <SelectionCheckbox
            checked={selected}
            onChange={() => onToggleSelected(job.id)}
            ariaLabel={`Select ${job.JobTitle?.label ?? "job"}`}
            className="mt-1"
          />
        )}
        <CompanyLogo
          logoUrl={job.Company?.logoUrl}
          name={job.Company?.label}
          className="h-10 w-10 min-w-10 rounded-lg"
        />
        <div className="min-w-0 flex-1">
          <div className="flex min-w-0 items-center gap-1.5">
            <Link
              href={`/dashboard/myjobs/${job?.id}`}
              className="truncate text-[15px] font-semibold text-foreground underline-offset-4 group-hover:text-primary group-hover:underline"
            >
              {job.JobTitle?.label}
            </Link>
            {notesCount > 0 && (
              <Badge
                variant="secondary"
                className="h-5 shrink-0 px-1.5 py-0 text-[11px] font-medium"
              >
                <StickyNote className="mr-0.5 h-3 w-3" />
                {notesCount}
              </Badge>
            )}
          </div>
          {job.Company?.id ? (
            <Link
              href={`/dashboard/admin/companies/${job.Company.id}`}
              className="mt-0.5 block truncate text-sm text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
            >
              {job.Company.label}
            </Link>
          ) : (
            <p className="mt-0.5 truncate text-sm text-muted-foreground">
              {job.Company?.label}
            </p>
          )}
        </div>
        <div className="shrink-0">
          {job.matchScore != null ? (
            <CircularScore score={job.matchScore} size="sm" animate={false} />
          ) : (
            <MatchJobButton jobId={job.id} />
          )}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
        {job.Location?.label && (
          <span className="flex min-w-0 items-center gap-1">
            <MapPin className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate">{job.Location.label}</span>
          </span>
        )}
        <span className="flex items-center gap-1 whitespace-nowrap">
          <Calendar className="h-3.5 w-3.5 shrink-0" />
          {job.appliedDate
            ? format(job.appliedDate, "PP")
            : job.applied
              ? "Applied"
              : "Not applied"}
        </span>
        {job.JobSource?.label && (
          <span className="flex min-w-0 items-center gap-1">
            <Globe className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate">{job.JobSource.label}</span>
          </span>
        )}
        {job.salaryRange && (
          <span className="flex min-w-0 items-center gap-1">
            <DollarSign className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate">{job.salaryRange}</span>
          </span>
        )}
      </div>

      <div className="mt-auto flex items-center justify-between gap-2 border-t pt-3">
        <div className="flex min-w-0 items-center gap-2">
          <JobStatusBadge job={job} />
          <span className="truncate text-xs text-muted-foreground">
            {meta.join(" · ")}
          </span>
        </div>
        <div className="flex items-center gap-0.5">
          <Button
            variant="ghost"
            size="icon"
            className="h-8 w-8 text-muted-foreground hover:text-foreground"
            title="Edit Job"
            aria-label="Edit Job"
            onClick={() => editJob(job.id)}
          >
            <Pencil className="h-3.5 w-3.5" />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            className="h-8 w-8 text-muted-foreground hover:text-destructive"
            title="Delete Job"
            aria-label="Delete Job"
            onClick={() => onDeleteJob(job.id)}
          >
            <Trash className="h-3.5 w-3.5" />
          </Button>
          <JobActionsMenu
            job={job}
            jobStatuses={jobStatuses}
            onChangeJobStatus={onChangeJobStatus}
            onAddNote={onAddNote}
          />
        </div>
      </div>
    </article>
  );
}
