"use client";

import {
  ArrowLeft,
  FileText,
  FileUser,
  Mic,
  MoreVertical,
  Pencil,
  Sparkles,
  StickyNote,
  Trash,
  Trash2,
} from "lucide-react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  JobResponse,
  getJobTypeLabel,
  getWorkplaceTypeLabel,
} from "@/models/job.model";
import { CompanyLogo } from "../CompanyLogo";

type JobDetailsHeaderProps = {
  job: JobResponse;
  updateStatusMenu?: React.ReactNode;
  coverLetterBlockedReason?: string;
  cvBlockedReason?: string;
  chatBusy: boolean;
  onBack: () => void;
  onMatch: () => void;
  onCoverLetter: () => void;
  onGenerateCv: () => void;
  onEdit: () => void;
  onDelete: () => void;
  onAddNote: () => void;
};

export function JobDetailsHeader({
  job,
  updateStatusMenu,
  coverLetterBlockedReason,
  cvBlockedReason,
  chatBusy,
  onBack,
  onMatch,
  onCoverLetter,
  onGenerateCv,
  onEdit,
  onDelete,
  onAddNote,
}: JobDetailsHeaderProps) {
  const details = [
    job.Location?.label,
    getJobTypeLabel(job.jobType),
    job.workplaceType ? getWorkplaceTypeLabel(job.workplaceType) : null,
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <div className="flex flex-col gap-4 rounded-xl border bg-card p-4 shadow-xs sm:p-5">
      <div className="flex min-w-0 items-start gap-3 sm:items-center sm:gap-4">
        <Button
          title="Go Back"
          variant="ghost"
          size="icon"
          className="-ml-1 h-9 w-9 shrink-0 text-muted-foreground hover:text-foreground"
          onClick={onBack}
        >
          <ArrowLeft className="h-4 w-4" />
          <span className="sr-only">Go Back</span>
        </Button>
        <CompanyLogo
          logoUrl={job.Company?.logoUrl}
          name={job.Company?.label}
          className="h-11 w-11 min-w-11 rounded-xl sm:h-12 sm:w-12"
        />
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-xl font-bold tracking-tight sm:text-2xl">
            {job.JobTitle?.label}
          </h1>
          <p className="mt-1 truncate text-sm text-muted-foreground">
            {job.Company?.label && (
              <Link
                href={`/dashboard/admin/companies/${job.Company.id}`}
                className="underline-offset-4 hover:text-foreground hover:underline"
              >
                {job.Company.label}
              </Link>
            )}
            {job.Company?.label && details && " · "}
            {details}
          </p>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2 border-t pt-4">
        {updateStatusMenu}
        <Button variant="outline" size="sm" className="h-9" asChild>
          <Link href={`/dashboard/interviews?jobId=${job.id}`}>
            <Mic className="h-4 w-4 sm:mr-1.5" />
            <span className="sr-only sm:not-sr-only sm:whitespace-nowrap">
              Interview
            </span>
          </Link>
        </Button>
        <Button
          variant="outline"
          size="sm"
          className="h-9 cursor-pointer"
          disabled={chatBusy}
          title={chatBusy ? "The assistant is busy" : undefined}
          onClick={onMatch}
        >
          <Sparkles className="h-4 w-4 sm:mr-1.5" />
          <span className="sr-only sm:not-sr-only sm:whitespace-nowrap">
            AI Match
          </span>
        </Button>
        <Button
          variant="outline"
          size="sm"
          className="h-9 cursor-pointer"
          data-testid="generate-cover-letter-btn"
          disabled={!!coverLetterBlockedReason}
          title={coverLetterBlockedReason}
          onClick={onCoverLetter}
        >
          <FileText className="h-4 w-4 sm:mr-1.5" />
          <span className="sr-only sm:not-sr-only sm:whitespace-nowrap">
            {job.coverLetterId ? "Regenerate Letter" : "Cover Letter"}
          </span>
        </Button>

        <Button
          variant="outline"
          size="sm"
          className="h-9 cursor-pointer"
          data-testid="generate-cv-btn"
          disabled={!!cvBlockedReason}
          title={cvBlockedReason}
          onClick={onGenerateCv}
        >
          <FileUser className="h-4 w-4 sm:mr-1.5" />
          <span className="sr-only sm:not-sr-only sm:whitespace-nowrap">
            {job.resumeId ? "Regenerate CV" : "Generate CV"}
          </span>
        </Button>

        <div className="ml-auto flex items-center gap-1">
          <Button
            title="Edit"
            variant="ghost"
            size="icon"
            className="h-9 w-9 text-muted-foreground hover:text-foreground"
            onClick={onEdit}
            data-testid="job-details-edit-btn"
          >
            <Pencil className="h-4 w-4" />
            <span className="sr-only">Edit</span>
          </Button>
          <Button
            title="Delete"
            variant="ghost"
            size="icon"
            className="h-9 w-9 text-muted-foreground hover:text-destructive"
            onClick={onDelete}
            data-testid="job-details-delete-btn"
          >
            <Trash2 className="h-4 w-4" />
            <span className="sr-only">Delete</span>
          </Button>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                aria-haspopup="true"
                size="icon"
                variant="ghost"
                className="h-9 w-9 text-muted-foreground hover:text-foreground"
                data-testid="job-details-actions-menu-btn"
              >
                <MoreVertical className="h-4 w-4" />
                <span className="sr-only">Toggle menu</span>
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-[200px]">
              <DropdownMenuLabel>Actions</DropdownMenuLabel>
              <DropdownMenuGroup>
                <DropdownMenuItem className="cursor-pointer" onClick={onEdit}>
                  <Pencil className="mr-2 h-4 w-4" />
                  Edit Job
                </DropdownMenuItem>
                <DropdownMenuItem className="cursor-pointer" onClick={onAddNote}>
                  <StickyNote className="mr-2 h-4 w-4" />
                  Add a Note
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  className="cursor-pointer text-destructive focus:text-destructive"
                  onClick={onDelete}
                >
                  <Trash className="mr-2 h-4 w-4" />
                  Delete
                </DropdownMenuItem>
              </DropdownMenuGroup>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>
    </div>
  );
}
