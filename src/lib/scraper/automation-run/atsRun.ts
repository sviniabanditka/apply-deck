import type {
  Automation,
  FunnelStage,
  JobBoard,
} from "@/models/automation.model";
import type { AtsProvider } from "../ats/types";
import type { PortalProvider } from "../portals/types";
import type { JobDetails } from "../types";
import { runAtsPipeline } from "../ats/pipeline";
import type { ScoredJob } from "../ats/pipeline";
import { dedupeJobs } from "../utils";
import { getExistingJobDedupeMap } from "@/lib/jobs/jobDedupe";
import { automationLogger } from "@/lib/automation-logger";
import { log } from "@/lib/telemetry";
import type { BoardFailure, RunnerResult, ResumeWithSections } from "./types";
import {
  getAutomationMatchLimit,
  getDefaultModelForProvider,
  getUserAiSettings,
} from "./aiSettings";
import {
  parseAtsConfig,
  parsePortalConfig,
  type SourceRunConfig,
} from "./config";
import { extractResumeSkills } from "./resumeText";
import { buildSkillTerms } from "./skillTags";
import { persistDiscoveredJob, scalePrerank } from "./persist";
import { matchJobToResume } from "./match";
import { finalizeRun, type FinalizeData } from "./finalize";

interface SourceFetchResult {
  jobs: JobDetails[];
  errors: { token: string; reason: string }[];
}

interface SourceRunArgs {
  automation: Automation;
  label: string;
  // The board written on the job record. Multi-source automations run one
  // source per iteration, so this is the provider that actually produced the
  // listing, not the automation's primary board.
  sourceBoard: JobBoard;
  // Companies for an ATS watchlist, queries for a portal search.
  totalSources: number;
  // Plural noun for the source kind, used in run messages ("boards" | "queries").
  sourceNoun: string;
  // Display names for source tokens in error summaries (ATS company names).
  sourceNames?: Map<string, string>;
  fetchJobs: () => Promise<SourceFetchResult>;
  config: SourceRunConfig;
  runId: string;
  resume: ResumeWithSections;
  signal?: AbortSignal;
}

// One pipeline for every source type: fetch -> dedupe -> prerank -> LLM match
// -> persist. ATS and portal runs differ only in how they fetch.
async function executeSourceRun({
  automation,
  label,
  sourceBoard,
  totalSources,
  sourceNoun,
  sourceNames,
  fetchJobs,
  config,
  runId,
  resume,
  signal,
}: SourceRunArgs): Promise<FinalizeData> {
  try {
    automationLogger.log(
      automation.id,
      "info",
      `${label} Fetching ${totalSources} source(s)...`,
    );

    const { jobs, errors } = await fetchJobs();

    for (const err of errors) {
      automationLogger.log(
        automation.id,
        "warning",
        `${label} Source '${err.token}' ${err.reason} — skipped`,
      );
    }

    const boardErrors: BoardFailure[] = errors.map((e) => ({
      token: e.token,
      name: sourceNames?.get(e.token) ?? e.token,
      reason: e.reason,
    }));
    const total = totalSources;

    if (errors.length > 0 && errors.length === total) {
      const message = `All ${total} ${sourceNoun} unreachable`;
      automationLogger.log(automation.id, "error", `${label} ${message}`);
            return {
        status: "failed",
        errorMessage: message,
        boardErrors,
        jobsSearched: 0,
        jobsDeduplicated: 0,
        jobsProcessed: 0,
        jobsMatched: 0,
        jobsSaved: 0,
      };    }

    const boardNote =
      errors.length > 0 ? `${errors.length} of ${total} boards unreachable` : null;
    // One place decides the terminal status for every completed path below.
    const outcome = (aiError: string | null) => ({
      status: aiError || boardNote ? ("completed_with_errors" as const) : ("completed" as const),
      // Joined only for Run History; notifications read aiError directly.
      errorMessage: [aiError, boardNote].filter(Boolean).join("; ") || undefined,
      aiError: aiError ?? undefined,
      boardErrors,
    });

    const jobsSearched = jobs.length;
    automationLogger.log(
      automation.id,
      "success",
      `${label} Fetched ${jobsSearched} jobs across ${total} source(s)`,
      { jobsSearched },
    );

    // Dedup against existing jobs and within this batch.
    const existingKeys = await getExistingJobDedupeMap(automation.userId);
    const dedupedJobs = dedupeJobs(jobs, existingKeys);
    const jobsDeduplicated = dedupedJobs.length;

    automationLogger.log(
      automation.id,
      "info",
      `${label} ${jobsDeduplicated} new jobs after dedup`,
      { jobsDeduplicated },
    );

    if (jobsDeduplicated === 0) {
      automationLogger.log(
        automation.id,
        "info",
        `${label} All fetched jobs already saved — nothing new to process`,
      );
            return {
        ...outcome(null),
        jobsSearched,
        jobsDeduplicated: 0,
        jobsProcessed: 0,
        jobsMatched: 0,
        jobsSaved: 0,
      };    }

    const resumeSkills = extractResumeSkills(resume);
    const skillTerms = buildSkillTerms(resume);

    // The distinct pool scoreJob actually ranks against. Surfacing it makes a
    // thin search visible instead of showing up only as an unexplained zero.
    const termCount = new Set(
      [...config.keywords, ...resumeSkills]
        .map((t) => t.trim().toLowerCase())
        .filter(Boolean),
    ).size;
    automationLogger.log(
      automation.id,
      "info",
      `${label} Ranking against ${termCount} search term(s) (${config.keywords.length} keyword(s) + ${resumeSkills.length} resume skill(s))`,
    );

    const pipeline = runAtsPipeline(dedupedJobs, config, resumeSkills, {
      corpus: jobs,
      k: config.topK,
    });

    if (config.strictLocation && config.locations.length > 0) {
      automationLogger.log(
        automation.id,
        "info",
        `${label} ${pipeline.funnel.located} jobs remaining after strict location filter`,
      );
    }

    const capped =
      pipeline.funnel.floorSurvivors > pipeline.funnel.relevant
        ? ` (capped to ${pipeline.funnel.relevant})`
        : "";
    automationLogger.log(
      automation.id,
      "info",
      `${label} ${pipeline.funnel.floorSurvivors} jobs cleared the relevance floor${capped}`,
    );
    if (pipeline.funnel.scoreCut > 0) {
      automationLogger.log(
        automation.id,
        "info",
        `${label} ${pipeline.funnel.scoreCut} of them too weakly related to analyze — skipped`,
      );
    }

    const buildFunnel = (analyzed: number, highlighted: number): string => {
      const stages: FunnelStage[] = [
        { key: "fetched", label: "Fetched", count: jobsSearched },
        { key: "dedup", label: "New", count: jobsDeduplicated },
      ];
      if (pipeline.funnel.located !== null) {
        stages.push({
          key: "located",
          label: "In location",
          count: pipeline.funnel.located,
        });
      }
      stages.push({
        key: "floor",
        label: "Relevant",
        count: pipeline.funnel.relevant,
      });
      stages.push({ key: "analyzed", label: "Analyzed", count: analyzed });
      stages.push({
        key: "highlighted",
        label: "Strong match",
        count: highlighted,
      });
      return JSON.stringify(stages);
    };

    if (pipeline.funnel.relevant === 0) {
      // Re-rank the pre-dedup corpus so an exhausted board (everything that
      // matches is already saved) reads differently from a search that matches
      // nothing at all. Only pays for itself on this zero path.
      const beforeDedup = runAtsPipeline(jobs, config, resumeSkills, {
        corpus: jobs,
        k: config.topK,
      });
      let reason: string;
      if (beforeDedup.funnel.relevant > 0) {
        reason = `all ${beforeDedup.funnel.relevant} matching job(s) on these boards are already in your list — no new postings since the last run`;
      } else if (pipeline.funnel.located === 0) {
        reason = `none of the ${jobsDeduplicated} new job(s) matched your location filter (${config.locations.join(", ")})`;
      } else {
        const checked = pipeline.funnel.located ?? jobsDeduplicated;
        reason = `none of the ${checked} job(s) checked contained any of your ${termCount} search term(s)`;
      }
      automationLogger.log(
        automation.id,
        "warning",
        `${label} No relevant jobs found — ${reason}. Run complete.`,
      );
            return {
        ...outcome(null),
        funnelStats: buildFunnel(0, 0),
        jobsSearched,
        jobsDeduplicated,
        jobsProcessed: 0,
        jobsMatched: 0,
        jobsSaved: 0,
      };    }

    const aiSettings = await getUserAiSettings(automation.userId);
    const modelName =
      aiSettings.model || getDefaultModelForProvider(aiSettings.provider);
    const limit = getAutomationMatchLimit(aiSettings.provider);

    let jobsSaved = 0;
    let jobsTagged = 0;
    let analyzed = 0;
    let highlighted = 0;
    let belowThreshold = 0;
    let aiError: string | null = null;

    // Save the un-analyzed tier (floor survivors beyond the top-K).
    if (signal?.aborted) {
      automationLogger.log(
        automation.id,
        "warning",
        `${label} Run aborted by user`,
      );
    }
    if (config.saveUnanalyzed) {
      for (const scored of pipeline.toSaveUnanalyzed) {
        if (signal?.aborted) break;
        try {
          const { saved, tagsApplied } = await persistDiscoveredJob(
            automation,
            scored.job,
            scalePrerank(scored.score),
            {
              prerankScore: scored.score,
              prerankComponents: scored.components,
              analyzed: false,
            },
            skillTerms,
            sourceBoard,
          );
          if (saved) {
            jobsSaved++;
            if (tagsApplied > 0) jobsTagged++;
          }
        } catch (err) {
          log.error("[ATS] Failed to save listing", {
            "automation.id": automation.id,
            source: label,
            error: String(err),
          });
        }
      }
    }

    // LLM-analyze the top-K.
    const totalToAnalyze = pipeline.toAnalyze.length;
    automationLogger.log(
      automation.id,
      "info",
      `${label} Running LLM analysis on top ${totalToAnalyze}...`,
    );

    const analyzeJob = async (scored: ScoredJob): Promise<void> => {
      // Queued tasks bail silently as slots free; the abort is logged once
      // after all dispatched tasks settle.
      if (signal?.aborted) return;

      const saveUnanalyzed = async () => {
        try {
          const { saved, tagsApplied } = await persistDiscoveredJob(
            automation,
            scored.job,
            scalePrerank(scored.score),
            {
              prerankScore: scored.score,
              prerankComponents: scored.components,
              analyzed: false,
            },
            skillTerms,
            sourceBoard,
          );
          if (saved) {
            jobsSaved++;
            if (tagsApplied > 0) jobsTagged++;
          }
        } catch (err) {
          log.error("[ATS] Failed to save listing", {
            "automation.id": automation.id,
            source: label,
            error: String(err),
          });
        }
      };

      if (aiError) {
        await saveUnanalyzed();
        return;
      }

      automationLogger.log(
        automation.id,
        "info",
        `${label} Analyzing: ${scored.job.title} at ${scored.job.company}`,
      );

      const matchResult = await matchJobToResume(
        scored.job,
        resume,
        sourceBoard,
        aiSettings,
        automation.userId,
        signal,
      );

      // Abort may have fired mid-call; bail before saving this job. This
      // check must come before the failure branch below, since an aborted
      // match resolves as a non-ai_unavailable failure and would otherwise
      // incorrectly saveUnanalyzed() a cancelled run's job.
      if (signal?.aborted) return;

      if (!matchResult.success) {
        if (matchResult.error === "ai_unavailable") {
          // Only the first concurrent task to fail logs; siblings stay quiet.
          if (!aiError) {
            aiError = `AI provider (${aiSettings.provider}) is not available.`;
            automationLogger.log(automation.id, "error", aiError);
          }
        } else {
          automationLogger.log(
            automation.id,
            "warning",
            `${label} LLM match failed: ${matchResult.error}`,
          );
        }
        await saveUnanalyzed();
        return;
      }

      analyzed++;
      const isStrong = matchResult.score >= automation.matchThreshold;
      if (isStrong) highlighted++;
      else belowThreshold++;

      automationLogger.log(
        automation.id,
        isStrong ? "success" : "info",
        `${label} Analyzed ${analyzed}/${totalToAnalyze}: ${scored.job.title} — ${matchResult.score}%${isStrong ? "" : ` (below ${automation.matchThreshold}% threshold — not saved)`}`,
        { score: matchResult.score, threshold: automation.matchThreshold },
      );

      if (!isStrong) return;

      try {
        const { saved, tagsApplied } = await persistDiscoveredJob(
          automation,
          scored.job,
          matchResult.score,
          {
            ...matchResult.data,
            resumeId: resume.id,
            resumeTitle: resume.title,
            matchedAt: new Date().toISOString(),
            provider: aiSettings.provider,
            model: modelName,
            prerankScore: scored.score,
            prerankComponents: scored.components,
            analyzed: true,
          },
          skillTerms,
          sourceBoard,
        );
        if (saved) {
          jobsSaved++;
          if (tagsApplied > 0) jobsTagged++;
        }
      } catch (err) {
        log.error("[ATS] Failed to save analyzed job", {
          "automation.id": automation.id,
          source: label,
          error: String(err),
        });
      }
    };

    await Promise.allSettled(
      pipeline.toAnalyze.map((scored) => limit(() => analyzeJob(scored))),
    );

    if (signal?.aborted) {
      automationLogger.log(
        automation.id,
        "warning",
        `${label} Run aborted by user`,
      );
    }

    automationLogger.log(
      automation.id,
      "success",
      `${label} LLM analysis complete (${analyzed}/${pipeline.toAnalyze.length} succeeded)`,
    );

    if (belowThreshold > 0) {
      automationLogger.log(
        automation.id,
        "info",
        `${label} ${belowThreshold} analyzed job(s) scored below your ${automation.matchThreshold}% threshold and were not saved`,
      );
    }

    if (jobsSaved > 0) {
      automationLogger.log(
        automation.id,
        "info",
        `${label} Tagged ${jobsTagged} of ${jobsSaved} saved job(s) with skills from your resume`,
      );
    }


        return {
      ...(signal?.aborted ? { status: "cancelled" as const } : outcome(aiError)),
      funnelStats: buildFunnel(analyzed, highlighted),
      jobsSearched,
      jobsDeduplicated,
      jobsProcessed: analyzed,
      jobsMatched: highlighted,
      jobsSaved,
    };  } catch (error) {
    // An abort surfaces here as an AbortError; finalize as cancelled, not failed.
    if (signal?.aborted || (error instanceof Error && error.name === "AbortError")) {
      automationLogger.log(automation.id, "warning", `${label} Run aborted by user`);
            return {
        status: "cancelled",
        jobsSearched: 0,
        jobsDeduplicated: 0,
        jobsProcessed: 0,
        jobsMatched: 0,
        jobsSaved: 0,
      };    }

    const message = error instanceof Error ? error.message : "Unknown error";
    automationLogger.log(
      automation.id,
      "error",
      `${label} Run failed: ${message}`,
    );
    log.error("[ATS] Run failed", {
      "automation.id": automation.id,
      "run.id": runId,
      source: label,
      error: message,
    });
        return {
      status: "failed",
      errorMessage: message,
      jobsSearched: 0,
      jobsDeduplicated: 0,
      jobsProcessed: 0,
      jobsMatched: 0,
      jobsSaved: 0,
    };  }
}

async function failRun(
  automation: Automation,
  runId: string,
  label: string,
  logMessage: string,
  errorMessage: string = logMessage,
): Promise<RunnerResult> {
  automationLogger.log(automation.id, "error", `${label} ${logMessage}`);
  automationLogger.endRun(automation.id);
  return await finalizeRun(runId, {
    status: "failed",
    errorMessage,
    jobsSearched: 0,
    jobsDeduplicated: 0,
    jobsProcessed: 0,
    jobsMatched: 0,
    jobsSaved: 0,
  });
}

export async function runAtsRun(
  automation: Automation,
  provider: AtsProvider,
  runId: string,
  resume: ResumeWithSections,
  signal?: AbortSignal,
): Promise<RunnerResult> {
  const label = `[${provider.label}]`;
  const config = parseAtsConfig(automation.sourceConfig, automation.jobBoard);
  if (!config || config.companies.length === 0) {
    return failRun(
      automation,
      runId,
      label,
      "No companies configured",
      "no_companies",
    );
  }

  const data = await executeSourceRun({
    automation,
    label,
    sourceBoard: provider.id,
    totalSources: config.companies.length,
    sourceNoun: "boards",
    sourceNames: new Map(config.companies.map((c) => [c.token, c.name])),
    fetchJobs: () => provider.search(config.companies),
    config,
    runId,
    resume,
    signal,
  });
  automationLogger.endRun(automation.id);
  return finalizeRun(runId, data);
}

export async function runPortalRun(
  automation: Automation,
  provider: PortalProvider,
  runId: string,
  resume: ResumeWithSections,
  signal?: AbortSignal,
): Promise<RunnerResult> {
  const label = `[${provider.label}]`;
  const config = parsePortalConfig(automation.sourceConfig, automation.jobBoard);
  if (!config || config.queries.length === 0) {
    return failRun(
      automation,
      runId,
      label,
      "No search queries configured",
      "no_queries",
    );
  }

  const data = await executeSourceRun({
    automation,
    label,
    sourceBoard: provider.id,
    totalSources: config.queries.length,
    sourceNoun: "queries",
    fetchJobs: () => provider.search(config.queries),
    config,
    runId,
    resume,
    signal,
  });
  automationLogger.endRun(automation.id);
  return finalizeRun(runId, data);
}

// --- Multi-source execution ---------------------------------------------------
// One automation may configure several boards at once (its sourceConfig is a
// map keyed by board). Each source runs the same pipeline; this layer only
// merges the per-source outcomes into the single run the user sees.

// Runs one source without finalizing; null when that source has no config.
export async function executeAtsSource(
  automation: Automation,
  provider: AtsProvider,
  runId: string,
  resume: ResumeWithSections,
  signal?: AbortSignal,
): Promise<FinalizeData | null> {
  const label = `[${provider.label}]`;
  const config = parseAtsConfig(automation.sourceConfig, provider.id);
  if (!config || config.companies.length === 0) return null;

  return executeSourceRun({
    automation,
    label,
    sourceBoard: provider.id,
    totalSources: config.companies.length,
    sourceNoun: "boards",
    sourceNames: new Map(config.companies.map((c) => [c.token, c.name])),
    fetchJobs: () => provider.search(config.companies),
    config,
    runId,
    resume,
    signal,
  });
}

export async function executePortalSource(
  automation: Automation,
  provider: PortalProvider,
  runId: string,
  resume: ResumeWithSections,
  signal?: AbortSignal,
): Promise<FinalizeData | null> {
  const label = `[${provider.label}]`;
  const config = parsePortalConfig(automation.sourceConfig, provider.id);
  if (!config || config.queries.length === 0) return null;

  return executeSourceRun({
    automation,
    label,
    sourceBoard: provider.id,
    totalSources: config.queries.length,
    sourceNoun: "queries",
    fetchJobs: () => provider.search(config.queries),
    config,
    runId,
    resume,
    signal,
  });
}

function mergeFunnelStats(parts: (string | undefined)[]): string | undefined {
  const byKey = new Map<string, { key: string; label: string; count: number }>();
  let sawAny = false;

  for (const part of parts) {
    if (!part) continue;
    sawAny = true;
    try {
      const stages = JSON.parse(part) as {
        key: string;
        label: string;
        count: number;
      }[];
      for (const stage of stages) {
        const existing = byKey.get(stage.key);
        if (existing) existing.count += stage.count;
        else byKey.set(stage.key, { ...stage });
      }
    } catch {
      // A malformed part never breaks the merged funnel.
    }
  }

  return sawAny ? JSON.stringify([...byKey.values()]) : undefined;
}

export function aggregateSourceOutcomes(
  parts: FinalizeData[],
): FinalizeData {
  const sum = (pick: (part: FinalizeData) => number) =>
    parts.reduce((total, part) => total + pick(part), 0);

  const cancelled = parts.some((part) => part.status === "cancelled");
  const allFailed = parts.every((part) => part.status === "failed");
  const anyDegraded = parts.some(
    (part) =>
      part.status === "completed_with_errors" || part.status === "failed",
  );

  const errors = [
    ...new Set(
      parts.flatMap((part) =>
        [part.errorMessage, part.aiError].filter(
          (value): value is string => Boolean(value),
        ),
      ),
    ),
  ];

  return {
    status: cancelled
      ? "cancelled"
      : allFailed
        ? "failed"
        : anyDegraded
          ? "completed_with_errors"
          : "completed",
    errorMessage: errors.length > 0 ? errors.join("; ") : undefined,
    funnelStats: mergeFunnelStats(parts.map((part) => part.funnelStats)),
    jobsSearched: sum((part) => part.jobsSearched),
    jobsDeduplicated: sum((part) => part.jobsDeduplicated),
    jobsProcessed: sum((part) => part.jobsProcessed),
    jobsMatched: sum((part) => part.jobsMatched),
    jobsSaved: sum((part) => part.jobsSaved),
    boardErrors: parts.flatMap((part) => part.boardErrors ?? []),
    aiError: parts.find((part) => part.aiError)?.aiError,
  };
}
