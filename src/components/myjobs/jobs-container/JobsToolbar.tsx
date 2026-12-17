"use client";
import { useState } from "react";
import { Download, RefreshCw } from "lucide-react";
import { CardHeader, CardTitle } from "../../ui/card";
import { Button } from "../../ui/button";
import { SearchInput } from "../../SearchInput";
import { RecordsCount } from "../../RecordsCount";
import { JobsViewToggle } from "../JobsViewToggle";
import { AddJob } from "../AddJob";
import { JobsFilterPopover } from "./JobsFilterPopover";
import { JobsFilterChips } from "./JobsFilterChips";
import {
  Company,
  JobFacets,
  JobListScope,
  JobLocation,
  JobResponse,
  JobSource,
  JobStatus,
  JobsViewMode,
  JobTitle,
  Tag,
} from "@/models/job.model";

// Presentational: the Jobs card header — title/count, primary actions,
// view toggle and the unified active-filter row.
export function JobsToolbar({
  jobsCount,
  totalJobs,
  initialLoading,
  viewMode,
  onChangeViewMode,
  companyLabel,
  onClearCompanyFilter,
  titleLabel,
  onClearTitleFilter,
  locationLabel,
  onClearLocationFilter,
  sourceLabel,
  onClearSourceFilter,
  onClearAllFilters,
  onReload,
  searchTerm,
  onSearchTermChange,
  facets,
  onApplyFacets,
  scope,
  onDownload,
  statuses,
  companies,
  titles,
  locations,
  sources,
  tags,
  editJob,
  resetEditJob,
  addJobInitialOpen,
}: {
  jobsCount: number;
  totalJobs: number;
  initialLoading: boolean;
  viewMode: JobsViewMode;
  onChangeViewMode: (mode: JobsViewMode) => void;
  companyLabel?: string | null;
  onClearCompanyFilter: () => void;
  titleLabel?: string | null;
  onClearTitleFilter: () => void;
  locationLabel?: string | null;
  onClearLocationFilter: () => void;
  sourceLabel?: string | null;
  onClearSourceFilter: () => void;
  onClearAllFilters: () => void;
  onReload: () => void;
  searchTerm: string;
  onSearchTermChange: (value: string) => void;
  facets: JobFacets;
  onApplyFacets: (facets: JobFacets) => void;
  scope: JobListScope;
  onDownload: () => void | Promise<void>;
  statuses: JobStatus[];
  companies: Company[];
  titles: JobTitle[];
  locations: JobLocation[];
  sources: JobSource[];
  tags: Tag[];
  editJob: JobResponse | null;
  resetEditJob: () => void;
  addJobInitialOpen: boolean;
}) {
  const [exporting, setExporting] = useState(false);

  const handleExport = async () => {
    if (exporting) return;
    setExporting(true);
    try {
      await onDownload();
    } finally {
      setExporting(false);
    }
  };

  const deepChips = [
    companyLabel && {
      key: "company",
      label: "Company",
      value: companyLabel,
      onClear: onClearCompanyFilter,
    },
    titleLabel && {
      key: "title",
      label: "Title",
      value: titleLabel,
      onClear: onClearTitleFilter,
    },
    locationLabel && {
      key: "location",
      label: "Location",
      value: locationLabel,
      onClear: onClearLocationFilter,
    },
    sourceLabel && {
      key: "source",
      label: "Source",
      value: sourceLabel,
      onClear: onClearSourceFilter,
    },
  ].filter(Boolean) as {
    key: string;
    label: string;
    value: string;
    onClear: () => void;
  }[];

  const hasChips =
    deepChips.length > 0 ||
    facets.statuses.length > 0 ||
    facets.acceptedDiscovered ||
    facets.jobTypes.length > 0 ||
    facets.workplaces.length > 0 ||
    facets.includeDismissed;

  return (
    <CardHeader className="flex flex-col gap-3 space-y-0 rounded-t-lg border-b bg-card px-4 py-4 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
          <CardTitle className="text-xl">Jobs</CardTitle>
          {!initialLoading && totalJobs > 0 && (
            <RecordsCount count={jobsCount} total={totalJobs} label="jobs" />
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <JobsViewToggle value={viewMode} onChange={onChangeViewMode} />
          <SearchInput
            value={searchTerm}
            onChange={onSearchTermChange}
            placeholder="Search jobs..."
            className="sm:w-[190px] lg:w-[250px]"
          />
          <JobsFilterPopover
            statuses={statuses}
            facets={facets}
            search={searchTerm}
            scope={scope}
            onApply={onApplyFacets}
          />
          <Button
            size="sm"
            variant="outline"
            className="h-8 w-8 p-0"
            disabled={initialLoading || exporting}
            title="Reload jobs"
            aria-label="Reload jobs"
            onClick={onReload}
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${initialLoading ? "animate-spin" : ""}`}
            />
          </Button>
          <Button
            size="sm"
            variant="outline"
            className="h-8 w-8 p-0"
            disabled={exporting}
            title="Export jobs as CSV"
            aria-label="Export jobs"
            onClick={() => void handleExport()}
          >
            <Download className="h-3.5 w-3.5" />
          </Button>
          <div className="h-5 w-px bg-border" aria-hidden />
          <AddJob
            jobStatuses={statuses}
            companies={companies}
            jobTitles={titles}
            locations={locations}
            jobSources={sources}
            tags={tags}
            editJob={editJob}
            resetEditJob={resetEditJob}
            initialOpen={addJobInitialOpen}
          />
        </div>
      </div>
      {hasChips && (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t pt-3">
          <JobsFilterChips
            statuses={statuses}
            facets={facets}
            onChange={onApplyFacets}
            deepChips={deepChips}
            onClearAll={onClearAllFilters}
          />
        </div>
      )}
    </CardHeader>
  );
}
