import "server-only";

import { tool, type LanguageModel, type UIMessageStreamWriter } from "ai";
import { TEMPERATURES } from "@/lib/ai/config";
import { APP_CONSTANTS } from "@/lib/constants";
import { AGENT_TOOL_DESCRIPTIONS } from "@/lib/agent/prompt";
import { AgentCvSchema } from "@/models/agent.schema";
import { resolveJobForAgent } from "@/lib/agent/jobLookup";
import { resolveMasterResumeForAgent } from "@/lib/agent/resumeLookup";
import { preprocessResume } from "@/lib/ai/tools/preprocessing";
import { preprocessJob } from "@/lib/ai/tools/preprocessing-job";
import {
  TAILORED_CV_SYSTEM_PROMPT,
  buildTailoredCvPrompt,
} from "@/lib/ai/prompts/tailored-cv";
import { extractMatchGuidance } from "@/lib/ai/coverLetter/matchGuidance";
import { stripThinking } from "@/lib/ai/stripThinking";
import { extractJsonObject } from "@/lib/workflows/parse";
import { TailoredCvDraftSchema } from "@/models/tailoredCv.schema";
import {
  pickTailoredExperience,
  selectTailoredSkills,
} from "@/lib/tailoredCv";
import { saveTailoredCvForJob } from "@/actions/cv.actions";
import {
  runNestedGeneration,
  type NestedGenerationGuard,
} from "@/lib/agent/nestedGeneration";
import type {
  AgentCvExperiencePreview,
  AgentCvResult,
} from "@/models/agent.model";
import type { Resume } from "@/models/profile.model";

type GenerateCvContext = {
  userId: string;
  pageJobId?: string;
  model: LanguageModel;
  provider: string;
  modelName: string;
  writer: UIMessageStreamWriter;
  guard: NestedGenerationGuard;
};

const formatMonth = (date: Date | string | null | undefined): string => {
  if (!date) return "";
  const value = new Date(date);
  if (Number.isNaN(value.getTime())) return "";
  return value.toLocaleDateString("en-US", {
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
};

const formatPeriod = (
  start: Date | string | null | undefined,
  end: Date | string | null | undefined,
): string | undefined => {
  const from = formatMonth(start);
  if (!from) return undefined;
  const to = formatMonth(end) || "Present";
  return `${from} – ${to}`;
};

type MasterExperienceLike = {
  title?: string;
  company?: string;
  period?: string;
  description?: string | null;
};

// The save action pairs draft.experience[i] with the master resume's i-th
// experience, so the preview does the same walk over the master sections.
function collectMasterExperiences(
  sections: Resume["ResumeSections"] | undefined,
): {
  meta: MasterExperienceLike;
  description: string;
}[] {
  return (sections ?? []).flatMap((section) =>
    (section.workExperiences ?? []).map((work) => ({
      meta: {
        title: work.jobTitle?.label ?? work.jobTitle?.value ?? "",
        company: work.Company?.label ?? "",
        period: formatPeriod(work.startDate, work.endDate),
      },
      description: work.description ?? "",
    })),
  );
}

/**
 * Nested tool that tailors the user's master CV to the job in page context
 * and saves the result as a new Resume linked to that job. Like
 * generate_cover_letter, userId and pageJobId are closure parameters, never
 * model input.
 */
export function buildGenerateCvTool(ctx: GenerateCvContext) {
  return tool({
    description: AGENT_TOOL_DESCRIPTIONS.generate_cv,
    inputSchema: AgentCvSchema,
    // No needsApproval: the tailored CV lands in the caller's own resumes and
    // is linked to their job, like generate_cover_letter.
    execute: async (
      raw,
      { toolCallId, abortSignal },
    ): Promise<AgentCvResult> => {
      const jobLookup = await resolveJobForAgent(ctx.userId, ctx.pageJobId);
      if (jobLookup.status === "no_job") return { status: "no_job" };

      const job = jobLookup.job;
      const jobTitle = job.JobTitle?.label ?? "this job";
      const company = job.Company?.label ?? "";

      if (job.descriptionCompleteness === "title-only") {
        return { status: "no_description", jobTitle };
      }

      // No pageResumeId here: the tailored CV is built from the user's master
      // (default) resume unless they explicitly named another base resume.
      const resumeLookup = await resolveMasterResumeForAgent(ctx.userId, {
        title: raw?.resumeTitle,
      });
      if (resumeLookup.status === "no_resumes") return { status: "no_resumes" };
      if (resumeLookup.status === "needs_selection") {
        return { status: "needs_selection", resumes: resumeLookup.resumes };
      }

      const master = resumeLookup.resume;
      const [resumePre, jobPre] = await Promise.all([
        preprocessResume(master),
        preprocessJob(job),
      ]);
      if (!jobPre.success) {
        return {
          status: "unreadable",
          what: "job",
          title: jobTitle,
          reason:
            "Its description may be too short or missing. Add the full posting and try again.",
        };
      }
      if (!resumePre.success) {
        return {
          status: "unreadable",
          what: "resume",
          title: master.title,
          reason:
            "It has too little content to tailor from. Fill in your master CV under Profile → Resumes and try again.",
        };
      }

      const generation = await runNestedGeneration({
        model: ctx.model,
        userId: ctx.userId,
        system: TAILORED_CV_SYSTEM_PROMPT,
        prompt: buildTailoredCvPrompt(
          resumePre.data.normalizedText,
          jobPre.data.normalizedText,
          extractMatchGuidance(job.matchData),
        ),
        temperature: TEMPERATURES.FEEDBACK,
        numCtx: APP_CONSTANTS.AI_OLLAMA_NUM_CTX,
        timeoutMs: APP_CONSTANTS.AI_CV_TIMEOUT_MS,
        writer: ctx.writer,
        toolCallId,
        abortSignal,
        guard: ctx.guard,
        label: "generate_cv",
        provider: ctx.provider,
        modelName: ctx.modelName,
        // The raw response is JSON mapped onto resume sections; streaming it
        // into the transcript would show syntax, not a readable CV.
        streamToTranscript: false,
        attrs: {
          "applydeck.input.resume_chars": resumePre.data.normalizedText.length,
          "applydeck.input.job_chars": jobPre.data.normalizedText.length,
        },
      });
      if (generation.status === "busy") {
        return {
          status: "generation_failed",
          jobTitle,
          reason:
            "Another analysis is already running — ask for this one once it finishes.",
        };
      }
      if (generation.status === "incomplete") {
        return {
          status: "generation_failed",
          jobTitle,
          reason: "The CV stopped before it finished, so nothing was saved.",
        };
      }
      if (generation.status === "failed") {
        return {
          status: "generation_failed",
          jobTitle,
          reason: "The CV could not be generated. Try again in a moment.",
        };
      }

      const rawText = stripThinking(generation.text).trim();
      let draft;
      try {
        draft = TailoredCvDraftSchema.parse(extractJsonObject(rawText));
      } catch {
        return {
          status: "generation_failed",
          jobTitle,
          reason:
            "The CV came back in an unexpected format, so nothing was saved.",
        };
      }

      const masterSkills = (master.ResumeSections ?? []).flatMap((section) =>
        (section.skills ?? []).map((skill) => ({
          tagId: skill.tagId,
          category: skill.category,
          label: skill.Tag?.label ?? "",
        })),
      );
      const selectedSkills = selectTailoredSkills(masterSkills, draft.skills);

      const masterExperiences = collectMasterExperiences(
        master.ResumeSections,
      );
      const experience: AgentCvExperiencePreview[] = masterExperiences.map(
        (role, index) => {
          const tailored = pickTailoredExperience(
            role.description,
            draft.experience[index],
          );
          return {
            title: role.meta.title ?? "",
            company: role.meta.company ?? "",
            period: role.meta.period,
            intro: tailored.intro || undefined,
            bullets: tailored.bullets,
          };
        },
      );

      const saveResult = await saveTailoredCvForJob({
        jobId: job.id!,
        masterResumeId: master.id!,
        draft,
      });
      const saved = saveResult?.success === true;
      const savedData = saved ? saveResult.data : undefined;

      return {
        status: "ok",
        jobId: job.id!,
        jobTitle,
        company,
        masterResumeId: master.id!,
        masterResumeTitle: master.title,
        resumeId: savedData?.id,
        resumeTitle: savedData?.title,
        headline: draft.headline,
        summary: draft.summary,
        skills: selectedSkills.map((skill) => skill.label),
        experience,
        saved,
        saveError: saved
          ? undefined
          : (saveResult?.message ?? "The CV could not be saved."),
      };
    },
  });
}
