import type { JobBoard, PortalQuery } from "@/models/automation.model";
import type { JobDetails } from "../types";

// One saved search. Unlike an ATS watchlist (a set of companies), a portal
// source is a query: keywords + optional location / workplace filter.
export type { PortalQuery };

export interface PortalSearchResult {
  jobs: JobDetails[];
  errors: { token: string; reason: string }[];
}

export interface PortalProvider {
  id: JobBoard;
  label: string;
  search(queries: PortalQuery[]): Promise<PortalSearchResult>;
}
