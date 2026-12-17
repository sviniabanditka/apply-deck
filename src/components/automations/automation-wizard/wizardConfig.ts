import { APP_CONSTANTS } from "@/lib/constants";
import type { CreateAutomationInput } from "@/models/automation.schema";
import type { PortalSourceConfig } from "@/models/automation.model";
import type { AtsConfigValue } from "../AtsSearchStep";

export type AtsKey = "greenhouse" | "lever" | "ashby";
export type PortalKey =
  | "linkedin"
  | "freehire"
  | "dou"
  | "djinni"
  | "jobico"
  | "workua"
  | "robotaua"
  | "remoteok"
  | "arbeitnow"
  | "himalayas"
  | "wwr"
  | "workingnomads"
  | "relocate"
  | "jobgether"
  | "remoterocketship"
  | "wttj"
  | "indeed"
  | "flexjobs"
  | "fractionaljobs"
  | "gofractional"
  | "eures"
  | "stepstone"
  | "bayt";
export type SourceKey = AtsKey | PortalKey;

export const EMPTY_ATS: AtsConfigValue = {
  companies: [],
  targetTitles: [],
  keywords: [],
  locations: [],
  strictLocation: false,
  topK: APP_CONSTANTS.MAX_JOBS_PER_RUN,
  saveUnanalyzed: true,
};

export const EMPTY_PORTAL: PortalSourceConfig = {
  queries: [],
  targetTitles: [],
  keywords: [],
  locations: [],
  strictLocation: false,
  topK: APP_CONSTANTS.MAX_JOBS_PER_RUN,
  saveUnanalyzed: true,
};

export const STEPS = [
  { id: "basics", title: "Basics", description: "Name your automation" },
  { id: "search", title: "Search", description: "Configure search criteria" },
  { id: "resume", title: "Resume", description: "Select resume for matching" },
  { id: "matching", title: "Matching", description: "Set match threshold" },
  { id: "schedule", title: "Schedule", description: "When to run" },
  { id: "review", title: "Review", description: "Confirm settings" },
];

export const HOURS = Array.from({ length: 24 }, (_, i) => ({
  value: i,
  label: `${i.toString().padStart(2, "0")}:00`,
}));

export function parseEditSourceConfig(
  sc?: string | null,
): CreateAutomationInput["sourceConfig"] | undefined {
  if (!sc) return undefined;
  try {
    const parsed = JSON.parse(sc);
    return parsed?.greenhouse ||
      parsed?.lever ||
      parsed?.ashby ||
      parsed?.linkedin ||
      parsed?.freehire
      ? parsed
      : undefined;
  } catch {
    return undefined;
  }
}

export interface WizardResume {
  id: string;
  title: string;
  sectionCount: number;
}

export const SOURCE_LABELS: Record<SourceKey, string> = {
  greenhouse: "Greenhouse",
  lever: "Lever",
  ashby: "Ashby",
  linkedin: "LinkedIn",
  freehire: "freehire.me",
  dou: "DOU.ua",
  djinni: "Djinni",
  jobico: "Jobico",
  workua: "Work.ua",
  robotaua: "Robota.ua",
  remoteok: "RemoteOK",
  arbeitnow: "Arbeitnow",
  himalayas: "Himalayas",
  wwr: "We Work Remotely",
  workingnomads: "Working Nomads",
  relocate: "Relocate.me",
  jobgether: "Jobgether",
  remoterocketship: "Remote Rocketship",
  wttj: "Welcome to the Jungle",
  indeed: "Indeed",
  flexjobs: "FlexJobs",
  fractionaljobs: "Fractional Jobs",
  gofractional: "GoFractional",
  eures: "EURES",
  stepstone: "StepStone",
  bayt: "Bayt",
};

const PORTAL_KEYS: SourceKey[] = [
  "linkedin",
  "freehire",
  "dou",
  "djinni",
  "jobico",
  "workua",
  "robotaua",
  "remoteok",
  "arbeitnow",
  "himalayas",
  "wwr",
  "workingnomads",
  "relocate",
  "jobgether",
  "remoterocketship",
  "wttj",
  "indeed",
  "flexjobs",
  "fractionaljobs",
  "gofractional",
  "eures",
  "stepstone",
  "bayt",
];

// Boards that actually carry items in a multi-source config (an untouched or
// emptied board entry does not count as a channel).
export function configuredSourceBoards(
  sourceConfig: CreateAutomationInput["sourceConfig"],
): SourceKey[] {
  if (!sourceConfig) return [];
  const boards: SourceKey[] = [];
  for (const board of Object.keys(SOURCE_LABELS) as SourceKey[]) {
    const entry = sourceConfig[board] as
      | { companies?: unknown[]; queries?: { keywords?: string }[] }
      | undefined;
    if (!entry) continue;
    if (PORTAL_KEYS.includes(board)) {
      if ((entry.queries ?? []).some((query) => query.keywords?.trim()))
        boards.push(board);
    } else if ((entry.companies?.length ?? 0) > 0) {
      boards.push(board);
    }
  }
  return boards;
}

export function summarizeSources(
  sourceConfig: CreateAutomationInput["sourceConfig"],
): string {
  return configuredSourceBoards(sourceConfig)
    .map((board) => {
      const entry = sourceConfig?.[board] as any;
      if (PORTAL_KEYS.includes(board)) {
        const keywords = (entry.queries ?? [])
          .map((query: any) => query.keywords)
          .filter(Boolean)
          .join(", ");
        return `${SOURCE_LABELS[board]}: ${keywords}`;
      }
      return `${SOURCE_LABELS[board]}: ${entry.companies?.length ?? 0} companies`;
    })
    .join(" · ");
}

// Adds (with an empty default config) or removes one channel from a
// multi-source config. Pure: the wizard form stays the single owner of the
// value, this is just the toggle arithmetic.
export function toggleSourceChannel(
  sourceConfig: CreateAutomationInput["sourceConfig"],
  board: SourceKey,
  checked: boolean,
): CreateAutomationInput["sourceConfig"] {
  const next = { ...(sourceConfig ?? {}) } as Record<string, unknown>;
  if (checked) {
    if (!next[board]) {
      next[board] = PORTAL_KEYS.includes(board) ? EMPTY_PORTAL : EMPTY_ATS;
    }
  } else {
    delete next[board];
  }
  return next as CreateAutomationInput["sourceConfig"];
}

export function hasSourceChannel(
  sourceConfig: CreateAutomationInput["sourceConfig"],
  board: SourceKey,
): boolean {
  return Boolean(
    sourceConfig && Object.prototype.hasOwnProperty.call(sourceConfig, board),
  );
}

export interface SharedSearchOptions {
  phrases: string[];
  location: string;
  remote?: "remote" | "hybrid" | "onsite";
  limit?: number;
  jobageDays?: number;
  topK: number;
  saveUnanalyzed: boolean;
}

export const DEFAULT_SHARED_OPTIONS: SharedSearchOptions = {
  phrases: [],
  location: "",
  remote: undefined,
  limit: 10,
  jobageDays: 30,
  topK: EMPTY_ATS.topK ?? 5,
  saveUnanalyzed: true,
};

// Reads the shared options back out of a stored multi-source config: phrases
// are the union of portal query keywords (falling back to ATS titles), the
// rest comes from the first board that carries them.
export function deriveSharedOptions(
  sourceConfig: CreateAutomationInput["sourceConfig"],
): SharedSearchOptions {
  const phrases: string[] = [];
  const addPhrase = (value: unknown) => {
    if (typeof value !== "string") return;
    const trimmed = value.trim();
    if (trimmed && !phrases.includes(trimmed)) phrases.push(trimmed);
  };

  let location = "";
  let remote: SharedSearchOptions["remote"];
  let limit: number | undefined;
  let jobageDays: number | undefined;
  let topK = DEFAULT_SHARED_OPTIONS.topK;
  let saveUnanalyzed = true;

  for (const board of Object.keys(SOURCE_LABELS) as SourceKey[]) {
    const entry = sourceConfig?.[board] as any;
    if (!entry) continue;
    if (PORTAL_KEYS.includes(board)) {
      for (const query of entry.queries ?? []) {
        addPhrase(query.keywords);
        if (!location && query.location) location = query.location;
        if (!remote && query.remote) remote = query.remote;
        if (limit === undefined && query.limit) limit = query.limit;
        if (jobageDays === undefined && query.jobageDays)
          jobageDays = query.jobageDays;
      }
    } else {
      for (const title of entry.targetTitles ?? []) addPhrase(title);
      for (const keyword of entry.keywords ?? []) addPhrase(keyword);
      if (!location && entry.locations?.[0]) location = entry.locations[0];
    }
    if (typeof entry.topK === "number") topK = entry.topK;
    if (entry.saveUnanalyzed !== undefined)
      saveUnanalyzed = entry.saveUnanalyzed !== false;
  }

  return { phrases, location, remote, limit, jobageDays, topK, saveUnanalyzed };
}

// Rebuilds every selected channel's config from the one shared option set.
// ATS boards keep their own companies; everything else (queries, titles,
// keywords, location, limits) comes from the shared options.
export function buildSharedSourceConfig(
  current: CreateAutomationInput["sourceConfig"],
  options: SharedSearchOptions,
): CreateAutomationInput["sourceConfig"] {
  if (!current) return current;
  const next: Record<string, unknown> = { ...current };

  for (const board of Object.keys(SOURCE_LABELS) as SourceKey[]) {
    if (!hasSourceChannel(current, board)) continue;
    const existing = (current[board] ?? {}) as Record<string, unknown>;
    const shared = {
      targetTitles: options.phrases,
      keywords: options.phrases,
      locations: options.location ? [options.location] : [],
      strictLocation: false,
      topK: options.topK,
      saveUnanalyzed: options.saveUnanalyzed,
    };
    if (PORTAL_KEYS.includes(board)) {
      next[board] = {
        ...existing,
        ...shared,
        queries: options.phrases.map((phrase) => ({
          keywords: phrase,
          location: options.location || undefined,
          remote: options.remote,
          limit: options.limit,
          jobageDays: options.jobageDays,
        })),
      };
    } else {
      next[board] = {
        ...existing,
        ...shared,
        companies: existing.companies ?? [],
      };
    }
  }

  return next as CreateAutomationInput["sourceConfig"];
}
