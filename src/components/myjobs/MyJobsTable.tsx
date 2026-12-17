"use client";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "../ui/table";
import { Pencil, StickyNote, Trash } from "lucide-react";
import { Badge } from "../ui/badge";
import { Button } from "../ui/button";
import { format } from "date-fns";
import { useState } from "react";
import {
  JobResponse,
  JobSortField,
  JobStatus,
  getJobTypeLabel,
  getWorkplaceTypeLabel,
} from "@/models/job.model";
import type { SortState } from "@/models/sort.model";
import { SortableTableHead } from "../SortableTableHead";
import Link from "next/link";
import { DeleteAlertDialog } from "../DeleteAlertDialog";
import { CircularScore } from "@/components/CircularScore";
import { JobStatusBadgeMenu } from "./JobStatusBadgeMenu";
import { TooltipProvider } from "../ui/tooltip";
import { JobActionsMenu } from "./JobActionsMenu";
import { MatchJobButton } from "./MatchJobButton";
import { CompanyLogo } from "./CompanyLogo";
import { SelectionCheckbox } from "./SelectionCheckbox";

type MyJobsTableProps = {
  jobs: JobResponse[];
  jobStatuses: JobStatus[];
  deleteJob: (id: string) => void;
  editJob: (id: string) => void;
  onChangeJobStatus: (id: string, status: JobStatus) => void;
  onAddNote: (jobId: string) => void;
  sort: SortState<JobSortField> | null;
  onSort: (field: JobSortField) => void;
  selectedIds?: Set<string>;
  onToggleSelected?: (id: string) => void;
  onToggleSelectAll?: () => void;
  allSelected?: boolean;
};

function MyJobsTable({
  jobs,
  jobStatuses,
  deleteJob,
  editJob,
  onChangeJobStatus,
  onAddNote,
  sort,
  onSort,
  selectedIds,
  onToggleSelected,
  onToggleSelectAll,
  allSelected = false,
}: MyJobsTableProps) {
  const [alertOpen, setAlertOpen] = useState(false);
  const [jobIdToDelete, setJobIdToDelete] = useState("");

  const onDeleteJob = (jobId: string) => {
    setAlertOpen(true);
    setJobIdToDelete(jobId);
  };

  return (
    <TooltipProvider delayDuration={300}>
      <Table className="min-w-[860px] table-fixed">
        <TableHeader className="bg-muted/30">
          <TableRow className="hover:bg-transparent">
            {onToggleSelected && (
              <TableHead className="h-10 w-9 px-3">
                <SelectionCheckbox
                  checked={allSelected}
                  indeterminate={
                    !allSelected && (selectedIds?.size ?? 0) > 0
                  }
                  onChange={() => onToggleSelectAll?.()}
                  ariaLabel="Select all loaded jobs"
                />
              </TableHead>
            )}
            <SortableTableHead field="title" sort={sort} onSort={onSort}>
              Title
            </SortableTableHead>
            <SortableTableHead
              field="company"
              sort={sort}
              onSort={onSort}
              className="hidden w-[140px] px-3 sm:table-cell"
            >
              Company
            </SortableTableHead>
            <TableHead className="hidden w-[116px] whitespace-nowrap px-3 md:table-cell">
              Status
            </TableHead>
            <SortableTableHead
              field="matchScore"
              sort={sort}
              onSort={onSort}
              className="hidden w-[68px] whitespace-nowrap px-3 text-center md:table-cell"
            >
              Match
            </SortableTableHead>
            <SortableTableHead
              field="source"
              sort={sort}
              onSort={onSort}
              className="hidden w-[92px] whitespace-nowrap px-3 lg:table-cell"
            >
              Source
            </SortableTableHead>
            <SortableTableHead
              field="appliedDate"
              sort={sort}
              onSort={onSort}
              className="hidden w-[108px] whitespace-nowrap px-3 xl:table-cell"
            >
              Applied
            </SortableTableHead>
            <TableHead className="w-[116px] px-2 text-right">
              <span className="sr-only">Actions</span>
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {jobs.map((job: JobResponse) => {
            const isSelected = selectedIds?.has(job.id) ?? false;
            const meta = [
              getJobTypeLabel(job.jobType),
              job.workplaceType
                ? getWorkplaceTypeLabel(job.workplaceType)
                : null,
            ].filter(Boolean);
            return (
              <TableRow
                key={job.id}
                className={
                  isSelected
                    ? "group bg-primary/5 transition-colors"
                    : "group transition-colors hover:bg-muted/40"
                }
              >
                {onToggleSelected && (
                  <TableCell className="px-3 py-3">
                    <SelectionCheckbox
                      checked={isSelected}
                      onChange={() => onToggleSelected(job.id)}
                      ariaLabel={`Select ${job.JobTitle?.label ?? "job"}`}
                    />
                  </TableCell>
                )}
                <TableCell className="min-w-0 py-3 pl-3 pr-2">
                  <div className="flex min-w-0 items-center gap-3">
                    <CompanyLogo
                      logoUrl={job.Company?.logoUrl}
                      name={job.Company?.label}
                      className="h-9 w-9 min-w-9"
                    />
                    <div className="min-w-0">
                      <div className="flex min-w-0 items-center gap-1.5">
                        <Link
                          href={`/dashboard/myjobs/${job?.id}`}
                          className="truncate font-semibold text-foreground underline-offset-4 group-hover:text-primary group-hover:underline"
                        >
                          {job.JobTitle?.label}
                        </Link>
                        {(job._count?.Notes ?? 0) > 0 && (
                          <Badge
                            variant="secondary"
                            className="h-5 shrink-0 px-1.5 py-0 text-[11px] font-medium"
                          >
                            <StickyNote className="mr-0.5 h-3 w-3" />
                            {job._count!.Notes}
                          </Badge>
                        )}
                      </div>
                      <div className="mt-0.5 flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-0 text-xs text-muted-foreground">
                        {job.Location?.label && (
                          <span className="truncate">{job.Location.label}</span>
                        )}
                        {job.Location?.label && meta.length > 0 && (
                          <span aria-hidden>·</span>
                        )}
                        {meta.length > 0 && (
                          <span className="whitespace-nowrap">
                            {meta.join(" · ")}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                </TableCell>
                <TableCell className="hidden px-3 py-3 sm:table-cell">
                  {job.Company?.id ? (
                    <Link
                      href={`/dashboard/admin/companies/${job.Company.id}`}
                      className="block truncate text-xs font-medium text-foreground/75 underline-offset-4 hover:text-foreground hover:underline"
                      title={job.Company.label}
                    >
                      {job.Company.label}
                    </Link>
                  ) : (
                    <span className="block truncate text-xs text-muted-foreground">
                      {job.Company?.label}
                    </span>
                  )}
                </TableCell>
                <TableCell className="hidden px-3 py-3 md:table-cell">
                  <JobStatusBadgeMenu
                    job={job}
                    jobStatuses={jobStatuses}
                    onChangeJobStatus={onChangeJobStatus}
                    className="w-[104px] justify-center whitespace-nowrap"
                  />
                </TableCell>
                <TableCell className="hidden px-3 py-3 text-center md:table-cell">
                  {job.matchScore != null ? (
                    <CircularScore
                      score={job.matchScore}
                      size="sm"
                      animate={false}
                      className="mx-auto"
                    />
                  ) : (
                    <MatchJobButton jobId={job.id} />
                  )}
                </TableCell>
                <TableCell className="hidden px-3 py-3 lg:table-cell">
                  <span
                    className="block truncate text-xs text-muted-foreground"
                    title={job.JobSource?.label ?? undefined}
                  >
                    {job.JobSource?.label ?? "—"}
                  </span>
                </TableCell>
                <TableCell className="hidden px-3 py-3 text-xs xl:table-cell">
                  <span className="block whitespace-nowrap font-medium">
                    {job.appliedDate
                      ? format(job.appliedDate, "PP")
                      : "Not applied"}
                  </span>
                  {job.createdAt && (
                    <span className="block whitespace-nowrap text-[11px] text-muted-foreground">
                      Added {format(job.createdAt, "PP")}
                    </span>
                  )}
                </TableCell>
                <TableCell className="py-3 pl-1 pr-2">
                  <div className="flex items-center justify-end gap-0.5">
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-7 w-7 text-muted-foreground hover:text-foreground"
                      title="Edit Job"
                      aria-label="Edit Job"
                      onClick={() => editJob(job.id)}
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-7 w-7 text-muted-foreground hover:text-destructive"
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
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
      <DeleteAlertDialog
        pageTitle="job"
        open={alertOpen}
        onOpenChange={setAlertOpen}
        onDelete={() => deleteJob(jobIdToDelete)}
      />
    </TooltipProvider>
  );
}

export default MyJobsTable;
