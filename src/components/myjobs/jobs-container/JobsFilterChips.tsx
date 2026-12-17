"use client";
import { X } from "lucide-react";
import { EMPTY_JOB_FACETS, hasJobFacets } from "@/lib/jobs/jobFacets";
import {
  JobFacets,
  JobStatus,
  getJobTypeLabel,
  getWorkplaceTypeLabel,
} from "@/models/job.model";

export type ActiveFilterChip = {
  key: string;
  label: string;
  value: string;
  onClear: () => void;
};

// Unified "Filtered by" row: URL deep-link filters (company/title/location/
// source) and popover facets sit together, each removable, with one Clear all.
export function JobsFilterChips({
  statuses,
  facets,
  onChange,
  deepChips = [],
  onClearAll,
}: {
  statuses: JobStatus[];
  facets: JobFacets;
  onChange: (facets: JobFacets) => void;
  deepChips?: ActiveFilterChip[];
  onClearAll?: () => void;
}) {
  if (!hasJobFacets(facets) && deepChips.length === 0) return null;

  const statusLabels = [
    ...facets.statuses.map(
      (value) => statuses.find((s) => s.value === value)?.label ?? value,
    ),
    ...(facets.acceptedDiscovered ? ["Accepted (discovered)"] : []),
  ];

  const chips = [
    ...deepChips.map(({ key, label, value, onClear }) => ({
      key,
      name: label,
      value,
      clear: onClear,
    })),
    ...(statusLabels.length
      ? [
          {
            key: "status",
            name: "Status",
            value: statusLabels.join(", "),
            clear: () => onChange({ ...facets, statuses: [], acceptedDiscovered: false }),
          },
        ]
      : []),
    ...(facets.jobTypes.length
      ? [
          {
            key: "jobTypes",
            name: "Job type",
            value: facets.jobTypes.map((c) => getJobTypeLabel(c)).join(", "),
            clear: () => onChange({ ...facets, jobTypes: [] }),
          },
        ]
      : []),
    ...(facets.workplaces.length
      ? [
          {
            key: "workplaces",
            name: "Workplace",
            value: facets.workplaces.map((c) => getWorkplaceTypeLabel(c)).join(", "),
            clear: () => onChange({ ...facets, workplaces: [] }),
          },
        ]
      : []),
    ...(facets.includeDismissed
      ? [
          {
            key: "dismissed",
            name: "Dismissed",
            value: "Included",
            clear: () => onChange({ ...facets, includeDismissed: false }),
          },
        ]
      : []),
  ].filter((chip) => chip.value);

  return (
    <div className="flex w-full flex-wrap items-center gap-1.5">
      <span className="mr-1 text-xs font-medium text-muted-foreground">
        Filtered by
      </span>
      {chips.map((chip) => (
        <button
          key={chip.key}
          type="button"
          aria-label={`Remove ${chip.name} filter`}
          title={`${chip.name}: ${chip.value}`}
          onClick={chip.clear}
          className="inline-flex h-7 max-w-[260px] items-center gap-1.5 rounded-full border bg-muted/60 pl-2.5 pr-2 text-xs transition-colors hover:bg-muted"
        >
          <span className="text-muted-foreground">{chip.name}</span>
          <span className="truncate font-medium">{chip.value}</span>
          <X className="h-3 w-3 shrink-0 text-muted-foreground" />
        </button>
      ))}
      <button
        type="button"
        className="h-7 px-2 text-xs font-medium text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
        onClick={() => {
          if (onClearAll) onClearAll();
          else onChange(EMPTY_JOB_FACETS);
        }}
      >
        Clear all
      </button>
    </div>
  );
}
