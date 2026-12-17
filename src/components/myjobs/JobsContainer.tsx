"use client";
import { useEffect, useMemo, useState, useTransition } from "react";
import { Briefcase, SearchX } from "lucide-react";
import { Card, CardContent } from "../ui/card";
import { Loader } from "lucide-react";
import {
  bulkDeleteJobs,
  bulkUpdateJobStatus,
  deleteJobById,
  getJobDetails,
  updateJobStatus,
} from "@/actions/job.actions";
import { toastError, toastSuccess } from "@/lib/toast";
import {
  Company,
  JOB_SORT_FIELDS,
  JobLocation,
  JobSource,
  JobStatus,
  JobTitle,
  Tag,
} from "@/models/job.model";
import { useSort } from "@/hooks/useSort";
import Loading from "../Loading";
import { useRouter } from "next/navigation";
import MyJobsTable from "./MyJobsTable";
import MyJobsGrid from "./MyJobsGrid";
import { NoteDialog } from "./NoteDialog";
import { useJobFilters } from "./jobs-container/useJobFilters";
import { useJobsList } from "./jobs-container/useJobsList";
import { downloadJobsList } from "./jobs-container/downloadJobsCsv";
import { JobsToolbar } from "./jobs-container/JobsToolbar";
import { BulkActionsDock } from "./jobs-container/BulkActionsDock";
import { hasJobFacets } from "@/lib/jobs/jobFacets";
import { Button } from "../ui/button";

type MyJobsProps = {
  statuses: JobStatus[];
  companies: Company[];
  titles: JobTitle[];
  locations: JobLocation[];
  sources: JobSource[];
  tags: Tag[];
};

function JobsContainer({
  statuses,
  companies,
  titles,
  locations,
  sources,
  tags,
}: MyJobsProps) {
  const router = useRouter();
  const [editJob, setEditJob] = useState(null);
  const [noteDialogOpen, setNoteDialogOpen] = useState(false);
  const [noteJobId, setNoteJobId] = useState("");
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [isBulkPending, startBulkTransition] = useTransition();

  const {
    queryParams,
    companyFilter,
    titleFilter,
    locationFilter,
    sourceFilter,
    appliedFilter,
    companyLabel,
    titleLabel,
    locationLabel,
    sourceLabel,
    clearCompanyFilter,
    clearTitleFilter,
    clearLocationFilter,
    clearSourceFilter,
    clearAllFilters,
    facets,
    applyFacets,
  } = useJobFilters({ companies, titles, locations, sources });

  const { sort, toggleSort } = useSort(JOB_SORT_FIELDS);

  const {
    jobs,
    viewMode,
    onChangeViewMode,
    totalJobs,
    searchTerm,
    setSearchTerm,
    initialLoading,
    listLoaded,
    loadingMore,
    loadJobs,
    reloadJobs,
    sentinelRef,
  } = useJobsList({
    companyFilter,
    appliedFilter,
    titleFilter,
    locationFilter,
    sourceFilter,
    facets,
    sort,
  });

  const onDeleteJob = async (jobId: string) => {
    const { res, success, message } = await deleteJobById(jobId);
    if (success) {
      toastSuccess(`Job has been deleted successfully`);
    } else {
      toastError(message);
    }
    reloadJobs();
  };

  const onEditJob = async (jobId: string) => {
    const { job, success, message } = await getJobDetails(jobId);
    if (!success) {
      toastError(message);
      return;
    }
    setEditJob(job);
  };

  const onChangeJobStatus = async (jobId: string, jobStatus: JobStatus) => {
    const { success, message } = await updateJobStatus(jobId, jobStatus);
    if (success) {
      router.refresh();
      toastSuccess(`Job has been updated successfully`);
    } else {
      toastError(message);
    }
    reloadJobs();
  };

  const resetEditJob = () => {
    setEditJob(null);
  };

  const onAddNote = (jobId: string) => {
    setNoteJobId(jobId);
    setNoteDialogOpen(true);
  };

  const toggleJobSelected = (jobId: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(jobId)) next.delete(jobId);
      else next.add(jobId);
      return next;
    });
  };

  const selectedJobs = useMemo(
    () => jobs.filter((job) => selectedIds.has(job.id)),
    [jobs, selectedIds],
  );
  const allLoadedSelected =
    jobs.length > 0 && selectedJobs.length === jobs.length;

  const toggleSelectAll = () => {
    setSelectedIds(
      allLoadedSelected ? new Set() : new Set(jobs.map((job) => job.id)),
    );
  };

  const clearSelection = () => setSelectedIds(new Set());

  // Escape clears a bulk selection without stealing the key when nothing is
  // selected (dialogs and inputs keep their own Escape handling).
  useEffect(() => {
    if (selectedIds.size === 0) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      const target = event.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.isContentEditable)
      ) {
        return;
      }
      setSelectedIds(new Set());
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [selectedIds]);

  const onBulkChangeStatus = (status: JobStatus) => {
    const ids = selectedJobs.map((job) => job.id);
    if (ids.length === 0) return;
    startBulkTransition(async () => {
      const result = await bulkUpdateJobStatus(ids, status);
      if (result?.success) {
        toastSuccess(
          `Status updated for ${result.updated ?? ids.length} job(s)`,
        );
        clearSelection();
        router.refresh();
        await reloadJobs();
      } else {
        toastError(result?.message);
      }
    });
  };

  const onBulkDelete = () => {
    const ids = selectedJobs.map((job) => job.id);
    if (ids.length === 0) return;
    startBulkTransition(async () => {
      const result = await bulkDeleteJobs(ids);
      if (result?.success) {
        toastSuccess(`Deleted ${result.deleted ?? ids.length} job(s)`);
        clearSelection();
        router.refresh();
        await reloadJobs();
      } else {
        toastError(result?.message);
      }
    });
  };

  const hasDeepFilters = Boolean(
    companyFilter || titleFilter || locationFilter || sourceFilter || appliedFilter,
  );
  const hasAnyFilters = hasJobFacets(facets) || hasDeepFilters;

  return (
    <>
      <Card x-chunk="dashboard-06-chunk-0" className="overflow-hidden">
        <JobsToolbar
          jobsCount={jobs.length}
          totalJobs={totalJobs}
          initialLoading={initialLoading}
          viewMode={viewMode}
          onChangeViewMode={onChangeViewMode}
          companyLabel={companyLabel}
          onClearCompanyFilter={clearCompanyFilter}
          titleLabel={titleLabel}
          onClearTitleFilter={clearTitleFilter}
          locationLabel={locationLabel}
          onClearLocationFilter={clearLocationFilter}
          sourceLabel={sourceLabel}
          onClearSourceFilter={clearSourceFilter}
          onClearAllFilters={clearAllFilters}
          onReload={() => loadJobs(1, searchTerm || undefined)}
          searchTerm={searchTerm}
          onSearchTermChange={setSearchTerm}
          facets={facets}
          onApplyFacets={applyFacets}
          scope={{
            companyValue: companyFilter || undefined,
            appliedOnly: appliedFilter || undefined,
            titleValue: titleFilter || undefined,
            locationValue: locationFilter || undefined,
            sourceValue: sourceFilter || undefined,
          }}
          onDownload={downloadJobsList}
          statuses={statuses}
          companies={companies}
          titles={titles}
          locations={locations}
          sources={sources}
          tags={tags}
          editJob={editJob}
          resetEditJob={resetEditJob}
          addJobInitialOpen={queryParams.get("add-job") === "true"}
        />
        <CardContent
          className={
            viewMode === "cards"
              ? selectedJobs.length > 0
                ? "p-4 pb-24"
                : "p-4"
              : selectedJobs.length > 0
                ? "p-0 pb-20"
                : "p-0"
          }
        >
          {initialLoading && (
            <div className="p-6">
              <Loading />
            </div>
          )}
          {!initialLoading && listLoaded && jobs.length === 0 && (
            <div className="flex flex-col items-center gap-3 px-6 py-14 text-center">
              <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-muted text-muted-foreground">
                {hasAnyFilters || searchTerm.trim() ? (
                  <SearchX className="h-6 w-6" />
                ) : (
                  <Briefcase className="h-6 w-6" />
                )}
              </div>
              {hasAnyFilters ? (
                <>
                  <p className="text-sm font-medium">No jobs match these filters.</p>
                  <p className="max-w-[42ch] text-xs text-muted-foreground">
                    Try removing a filter or broadening your search.
                  </p>
                  <Button size="sm" variant="outline" onClick={clearAllFilters}>
                    Clear all
                  </Button>
                </>
              ) : searchTerm.trim() ? (
                <>
                  <p className="text-sm font-medium">
                    No jobs match “{searchTerm.trim()}”.
                  </p>
                  <p className="max-w-[42ch] text-xs text-muted-foreground">
                    Try a different title, company, or keyword.
                  </p>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => setSearchTerm("")}
                  >
                    Clear search
                  </Button>
                </>
              ) : (
                <>
                  <p className="text-sm font-medium">No jobs yet</p>
                  <p className="max-w-[42ch] text-xs text-muted-foreground">
                    Add your first application with New Job — then track its
                    status, notes, documents and interviews here.
                  </p>
                </>
              )}
            </div>
          )}
          {initialLoading && loadingMore && (
            <div className="flex justify-center p-4">
              <Loader className="h-5 w-5 animate-spin text-primary" />
            </div>
          )}
          {jobs.length > 0 && (
            viewMode === "cards" ? (
              <MyJobsGrid
                jobs={jobs}
                jobStatuses={statuses}
                deleteJob={onDeleteJob}
                editJob={onEditJob}
                onChangeJobStatus={onChangeJobStatus}
                onAddNote={onAddNote}
                selectedIds={selectedIds}
                onToggleSelected={toggleJobSelected}
              />
            ) : (
              <MyJobsTable
                jobs={jobs}
                jobStatuses={statuses}
                deleteJob={onDeleteJob}
                editJob={onEditJob}
                onChangeJobStatus={onChangeJobStatus}
                onAddNote={onAddNote}
                sort={sort}
                onSort={toggleSort}
                selectedIds={selectedIds}
                onToggleSelected={toggleJobSelected}
                onToggleSelectAll={toggleSelectAll}
                allSelected={allLoadedSelected}
              />
            )
          )}
          {jobs.length > 0 && jobs.length < totalJobs && (
            <div ref={sentinelRef} className="flex justify-center p-4">
              {loadingMore && (
                <Loader className="h-5 w-5 animate-spin text-primary" />
              )}
            </div>
          )}
        </CardContent>
      </Card>
      <BulkActionsDock
        count={selectedJobs.length}
        statuses={statuses}
        isPending={isBulkPending}
        onChangeStatus={onBulkChangeStatus}
        onDelete={onBulkDelete}
        onClear={clearSelection}
      />
      <NoteDialog
        open={noteDialogOpen}
        onOpenChange={setNoteDialogOpen}
        jobId={noteJobId}
        onSaved={() => reloadJobs()}
      />
    </>
  );
}

export default JobsContainer;
