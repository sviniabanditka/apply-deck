import { z } from "zod";
import { APP_CONSTANTS } from "@/lib/constants";
// Deep-import (NOT the barrel) — utils.ts is pure; the barrel pulls scraper
// network code into the client bundle via this file's client consumers.
import { ATS_TOKEN_REGEX } from "@/lib/scraper/utils";

export const JobBoardSchema = z.enum([
  "greenhouse",
  "lever",
  "ashby",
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
]);

export const AutomationStatusSchema = z.enum(["active", "paused"]);

export const AutomationRunStatusSchema = z.enum([
  "running",
  "completed",
  "failed",
  "completed_with_errors",
  "blocked",
  "rate_limited",
]);

export const DiscoveryStatusSchema = z.enum(["new", "accepted", "dismissed"]);

export const GreenhouseCompanySchema = z.object({
  name: z.string().min(1).max(200),
  token: z.string().min(1).max(80),
});

export const GreenhouseSourceConfigSchema = z.object({
  companies: z
    .array(GreenhouseCompanySchema)
    .max(APP_CONSTANTS.ATS_MAX_COMPANIES),
  targetTitles: z.array(z.string().min(1).max(100)).optional(),
  keywords: z.array(z.string().min(1).max(100)).optional(),
  locations: z.array(z.string().min(1).max(100)).optional(),
  strictLocation: z.boolean().optional(),
  topK: z.number().int().min(1).max(APP_CONSTANTS.ATS_LISTING_CAP).optional(),
  saveUnanalyzed: z.boolean().optional(),
});

// Override `token` with the allowlist regex so a directly-POSTed Lever config
// can't smuggle a malformed token past the save boundary.
export const LeverCompanySchema = GreenhouseCompanySchema.extend({
  token: z.string().regex(ATS_TOKEN_REGEX),
  host: z.enum(["default", "eu"]).optional(),
});

// Same fields/MAX/cap as Greenhouse, `companies` swapped to LeverCompanySchema.
export const LeverSourceConfigSchema = GreenhouseSourceConfigSchema.extend({
  companies: z
    .array(LeverCompanySchema)
    .max(APP_CONSTANTS.ATS_MAX_COMPANIES),
});

// Same token allowlist as Lever (rejects path/query injection at the save
// boundary); no `host` — Ashby is single-host.
export const AshbyCompanySchema = GreenhouseCompanySchema.extend({
  token: z.string().regex(ATS_TOKEN_REGEX),
});

export const AshbySourceConfigSchema = GreenhouseSourceConfigSchema.extend({
  companies: z
    .array(AshbyCompanySchema)
    .max(APP_CONSTANTS.ATS_MAX_COMPANIES),
});

export const PortalQuerySchema = z.object({
  keywords: z.string().min(1, "Keywords are required").max(200),
  location: z.string().max(100).optional(),
  remote: z.enum(["remote", "hybrid", "onsite"]).optional(),
  limit: z.number().int().min(1).max(100).optional(),
  jobageDays: z.number().int().min(1).max(365).optional(),
});

export const PortalSourceConfigSchema = z.object({
  queries: z.array(PortalQuerySchema).min(1).max(10),
  targetTitles: z.array(z.string().min(1).max(100)).optional(),
  keywords: z.array(z.string().min(1).max(100)).optional(),
  locations: z.array(z.string().min(1).max(100)).optional(),
  strictLocation: z.boolean().optional(),
  topK: z.number().int().min(1).max(APP_CONSTANTS.ATS_LISTING_CAP).optional(),
  saveUnanalyzed: z.boolean().optional(),
});

export const SourceConfigSchema = z.object({
  greenhouse: GreenhouseSourceConfigSchema.optional(),
  lever: LeverSourceConfigSchema.optional(),
  ashby: AshbySourceConfigSchema.optional(),
  linkedin: PortalSourceConfigSchema.optional(),
  freehire: PortalSourceConfigSchema.optional(),
  dou: PortalSourceConfigSchema.optional(),
  djinni: PortalSourceConfigSchema.optional(),
  jobico: PortalSourceConfigSchema.optional(),
  workua: PortalSourceConfigSchema.optional(),
  robotaua: PortalSourceConfigSchema.optional(),
  remoteok: PortalSourceConfigSchema.optional(),
  arbeitnow: PortalSourceConfigSchema.optional(),
  himalayas: PortalSourceConfigSchema.optional(),
  wwr: PortalSourceConfigSchema.optional(),
  workingnomads: PortalSourceConfigSchema.optional(),
  relocate: PortalSourceConfigSchema.optional(),
  jobgether: PortalSourceConfigSchema.optional(),
  remoterocketship: PortalSourceConfigSchema.optional(),
  wttj: PortalSourceConfigSchema.optional(),
  indeed: PortalSourceConfigSchema.optional(),
  flexjobs: PortalSourceConfigSchema.optional(),
  fractionaljobs: PortalSourceConfigSchema.optional(),
  gofractional: PortalSourceConfigSchema.optional(),
  eures: PortalSourceConfigSchema.optional(),
  stepstone: PortalSourceConfigSchema.optional(),
  bayt: PortalSourceConfigSchema.optional(),
});

const PORTAL_BOARD_IDS = [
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
] as const;
const isPortalBoardId = (board: string): boolean =>
  (PORTAL_BOARD_IDS as readonly string[]).includes(board);

const ALL_BOARD_IDS = [
  "greenhouse",
  "lever",
  "ashby",
  ...PORTAL_BOARD_IDS,
] as const;

// The stored config is a union keyed by board; the cross-field checks only
// need to know whether each board's entry has companies or queries.
type SourceConfigShape = { companies?: unknown[]; queries?: unknown[] };
const readSourceConfig = (
  sourceConfig: unknown,
  board: string,
): SourceConfigShape => {
  const configs = sourceConfig as
    | Record<string, SourceConfigShape>
    | undefined;
  return configs?.[board] ?? {};
};

// An automation may configure several boards at once (multi-channel search).
// Every configured board must be non-empty, and at least one must exist; the
// issue path points at the primary board when nothing is configured at all.
function validateConfiguredSources(
  data: { jobBoard?: string; sourceConfig?: unknown },
  ctx: z.RefinementCtx,
) {
  if (!data.jobBoard) return;
  let anyConfigured = false;

  for (const board of ALL_BOARD_IDS) {
    const entry = readSourceConfig(data.sourceConfig, board);
    if (isPortalBoardId(board)) {
      if ((entry.queries?.length ?? 0) > 0) anyConfigured = true;
    } else if ((entry.companies?.length ?? 0) > 0) {
      anyConfigured = true;
    }
  }

  if (!anyConfigured) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: isPortalBoardId(data.jobBoard)
        ? ["sourceConfig", data.jobBoard, "queries"]
        : ["sourceConfig", data.jobBoard, "companies"],
      message: isPortalBoardId(data.jobBoard)
        ? "Add at least one search query or source"
        : "Select at least one company or source",
    });
  }
};

export const CreateAutomationSchema = z
  .object({
    name: z.string().min(1, "Name is required").max(100),
    jobBoard: JobBoardSchema,
    keywords: z.string().max(200).optional(),
    location: z.string().max(100).optional(),
    sourceConfig: SourceConfigSchema.optional(),
    resumeId: z.string().uuid("Invalid resume"),
    matchThreshold: z.number().min(0).max(100),
    scheduleHour: z.number().min(0).max(23),
  })
  .superRefine(validateConfiguredSources);

export const UpdateAutomationSchema = z
  .object({
    name: z.string().min(1).max(100).optional(),
    jobBoard: JobBoardSchema.optional(),
    keywords: z.string().max(200).optional(),
    location: z.string().max(100).optional(),
    sourceConfig: SourceConfigSchema.optional(),
    resumeId: z.string().uuid("Invalid resume").optional(),
    matchThreshold: z.number().min(0).max(100).optional(),
    scheduleHour: z.number().min(0).max(23).optional(),
  })
  .superRefine(validateConfiguredSources);

export type CreateAutomationInput = z.infer<typeof CreateAutomationSchema>;
export type UpdateAutomationInput = z.infer<typeof UpdateAutomationSchema>;
export type SourceConfigInput = z.infer<typeof SourceConfigSchema>;
export type GreenhouseSourceConfigInput = z.infer<
  typeof GreenhouseSourceConfigSchema
>;
