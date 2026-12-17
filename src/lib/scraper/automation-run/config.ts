import { APP_CONSTANTS } from "@/lib/constants";
import {
  ALL_JOB_BOARDS,
  isPortalBoard,
  type JobBoard,
  type PortalQuery,
} from "@/models/automation.model";

// Ranking knobs every source shares (ATS watchlists and portal queries alike).
export interface SourceRunConfig {
  targetTitles: string[];
  keywords: string[];
  locations: string[];
  strictLocation: boolean;
  topK: number;
  saveUnanalyzed: boolean;
}

export interface AtsRunConfig extends SourceRunConfig {
  companies: { name: string; token: string; host?: "default" | "eu" }[];
}

export interface PortalRunConfig extends SourceRunConfig {
  queries: PortalQuery[];
}

export function parseAtsConfig(
  sourceConfig: string | null | undefined,
  jobBoard: JobBoard,
): AtsRunConfig | null {
  if (!sourceConfig) return null;
  try {
    const parsed = JSON.parse(sourceConfig);
    const cfg = parsed?.[jobBoard];
    if (!cfg || !Array.isArray(cfg.companies)) return null;
    return {
      companies: cfg.companies,
      targetTitles: Array.isArray(cfg.targetTitles) ? cfg.targetTitles : [],
      keywords: Array.isArray(cfg.keywords) ? cfg.keywords : [],
      locations: Array.isArray(cfg.locations) ? cfg.locations : [],
      strictLocation: !!cfg.strictLocation,
      topK:
        typeof cfg.topK === "number" && cfg.topK > 0
          ? cfg.topK
          : APP_CONSTANTS.MAX_JOBS_PER_RUN,
      saveUnanalyzed: cfg.saveUnanalyzed !== false,
    };
  } catch {
    return null;
  }
}

export function parsePortalConfig(
  sourceConfig: string | null | undefined,
  jobBoard: JobBoard,
): PortalRunConfig | null {
  if (!sourceConfig) return null;
  try {
    const parsed = JSON.parse(sourceConfig);
    const cfg = parsed?.[jobBoard];
    if (!cfg || !Array.isArray(cfg.queries) || cfg.queries.length === 0) {
      return null;
    }
    return {
      queries: cfg.queries,
      targetTitles: Array.isArray(cfg.targetTitles) ? cfg.targetTitles : [],
      keywords: Array.isArray(cfg.keywords) ? cfg.keywords : [],
      locations: Array.isArray(cfg.locations) ? cfg.locations : [],
      strictLocation: !!cfg.strictLocation,
      topK:
        typeof cfg.topK === "number" && cfg.topK > 0
          ? cfg.topK
          : APP_CONSTANTS.MAX_JOBS_PER_RUN,
      saveUnanalyzed: cfg.saveUnanalyzed !== false,
    };
  } catch {
    return null;
  }
}

export interface AutomationSourceRef {
  board: JobBoard;
  kind: "ats" | "portal";
}

// Every source configured on one automation, primary board first. An
// automation normally configures exactly one board; configuring several in
// its sourceConfig turns a run into a multi-channel search.
export function resolveAutomationSources(
  sourceConfig: string | null | undefined,
  primaryBoard: JobBoard,
): AutomationSourceRef[] {
  if (!sourceConfig) return [];
  let parsed: any;
  try {
    parsed = JSON.parse(sourceConfig);
  } catch {
    return [];
  }

  const ordered = [
    primaryBoard,
    ...ALL_JOB_BOARDS.filter((board) => board !== primaryBoard),
  ];
  const sources: AutomationSourceRef[] = [];

  for (const board of ordered) {
    const cfg = parsed?.[board];
    if (!cfg) continue;
    if (isPortalBoard(board)) {
      if (Array.isArray(cfg.queries) && cfg.queries.length > 0) {
        sources.push({ board, kind: "portal" });
      }
    } else if (Array.isArray(cfg.companies) && cfg.companies.length > 0) {
      sources.push({ board, kind: "ats" });
    }
  }

  return sources;
}
