"use client";

import { useState } from "react";
import { ChevronDown, ChevronUp, ExternalLink } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type { JobBoard, LeverSourceConfig } from "@/models/automation.model";
import { companyBoardUrl } from "@/lib/atsBoardUrl";
import { APP_CONSTANTS } from "@/lib/constants";

// Pure JSON parse (no runner dependency — this is a client component, and
// runner.ts pulls the network-calling scraper into the client bundle). The raw
// parse may be missing any field, so it's a Partial of the config shape.
function parseAtsConfig(
  sourceConfig: string | null | undefined,
  jobBoard: JobBoard,
): Partial<LeverSourceConfig> | null {
  if (!sourceConfig) return null;
  try {
    return JSON.parse(sourceConfig)?.[jobBoard] ?? null;
  } catch {
    return null;
  }
}

interface AutomationSearchConfigProps {
  sourceConfig: string | null | undefined;
  jobBoard: JobBoard;
  retired: boolean;
}

const BOARD_LABELS: Record<string, string> = {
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

// Other channels configured on the same (multi-source) automation.
function otherConfiguredBoards(
  sourceConfig: string | null | undefined,
  primary: JobBoard,
): string[] {
  if (!sourceConfig) return [];
  try {
    const parsed = JSON.parse(sourceConfig);
    return Object.entries(parsed ?? {})
      .filter(([board, cfg]: [string, any]) => {
        if (board === primary || !cfg) return false;
        if (Array.isArray(cfg.queries))
          return cfg.queries.some((q: any) => q?.keywords?.trim());
        return Array.isArray(cfg.companies) && cfg.companies.length > 0;
      })
      .map(([board]) => BOARD_LABELS[board] ?? board);
  } catch {
    return [];
  }
}

export function AutomationSearchConfig({
  sourceConfig,
  jobBoard,
  retired,
}: AutomationSearchConfigProps) {
  const [showSearchConfig, setShowSearchConfig] = useState(false);

  const greenhouseConfig = retired
    ? null
    : (parseAtsConfig(sourceConfig, jobBoard) as
        | (Partial<LeverSourceConfig> & {
            queries?: {
              keywords: string;
              location?: string;              remote?: string;
            }[];
          })
        | null);

  if (!greenhouseConfig) return null;

  return (
    <>
      <Button
        variant="ghost"
        size="sm"
        className="mt-4 -ml-2 text-muted-foreground"
        onClick={() => setShowSearchConfig((prev) => !prev)}
      >
        {showSearchConfig ? (
          <ChevronUp className="h-4 w-4 mr-1" />
        ) : (
          <ChevronDown className="h-4 w-4 mr-1" />
        )}
        {showSearchConfig ? "Show less" : "Show more"}
      </Button>

      {showSearchConfig && (
        <div className="mt-4 pt-4 border-t grid grid-cols-2 md:grid-cols-4 gap-4">
          <div className="col-span-2 md:col-span-4">
            <p className="text-sm text-muted-foreground">
              {greenhouseConfig.queries ? "Search queries" : "Companies"}
            </p>
            {greenhouseConfig.queries ? (
              <div className="mt-1 flex flex-wrap gap-1">
                {greenhouseConfig.queries.map((query, index) => (
                  <Badge key={index} variant="secondary">
                    {query.keywords}
                    {query.location ? ` · ${query.location}` : ""}
                    {query.remote ? ` · ${query.remote}` : ""}
                  </Badge>
                ))}
              </div>
            ) : greenhouseConfig.companies?.length ? (
              <div className="mt-1 flex flex-wrap gap-1">
                {greenhouseConfig.companies.map((c) => (
                  <Badge key={c.token} variant="secondary" className="gap-1">
                    {c.name}
                    <a
                      href={companyBoardUrl(jobBoard, c)}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label={`Open ${c.name} job board`}
                      title="Open job board"
                      className="text-muted-foreground hover:text-foreground"
                    >
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  </Badge>
                ))}
              </div>
            ) : (
              <p className="font-medium">-</p>
            )}
          </div>
          {otherConfiguredBoards(sourceConfig, jobBoard).length > 0 && (
            <div className="col-span-2 md:col-span-4">
              <p className="text-sm text-muted-foreground">Also searching</p>
              <div className="mt-1 flex flex-wrap gap-1">
                {otherConfiguredBoards(sourceConfig, jobBoard).map((label) => (
                  <Badge key={label} variant="secondary">
                    {label}
                  </Badge>
                ))}
              </div>
              <p className="mt-1 text-xs text-muted-foreground">
                One run searches every channel and merges the results.
              </p>
            </div>
          )}
          <div>
            <p className="text-sm text-muted-foreground">Target titles</p>
            <p className="font-medium">
              {greenhouseConfig.targetTitles?.length
                ? greenhouseConfig.targetTitles.join(", ")
                : "Any"}
            </p>
          </div>
          <div>
            <p className="text-sm text-muted-foreground">Keywords</p>
            <p className="font-medium">
              {greenhouseConfig.keywords?.length
                ? greenhouseConfig.keywords.join(", ")
                : "None"}
            </p>
          </div>
          <div>
            <p className="text-sm text-muted-foreground">Locations</p>
            <p className="font-medium">
              {greenhouseConfig.locations?.length
                ? `${greenhouseConfig.locations.join(", ")}${
                    greenhouseConfig.strictLocation ? " (strict)" : ""
                  }`
                : "Any location"}
            </p>
          </div>
          <div>
            <p className="text-sm text-muted-foreground">
              Jobs analyzed per run
            </p>
            <p className="font-medium">
              {greenhouseConfig.topK ?? APP_CONSTANTS.MAX_JOBS_PER_RUN}
            </p>
          </div>
          <div>
            <p className="text-sm text-muted-foreground">Extra listings</p>
            <p className="font-medium">
              {greenhouseConfig.saveUnanalyzed !== false
                ? "Saved"
                : "Not saved"}
            </p>
          </div>
        </div>
      )}
    </>
  );
}
