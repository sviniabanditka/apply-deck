import type { LanguageModel, ToolSet, UIMessageStreamWriter } from "ai";
import type { PageContext } from "@/models/agent.model";
import type { NestedGenerationGuard } from "@/lib/agent/nestedGeneration";
import { buildAddJobTool } from "./addJob";
import { buildFetchJobUrlTool } from "./fetchJobUrl";
import { buildGetResumeTool } from "./getResume";
import { buildReviewResumeTool } from "./reviewResume";
import { buildMatchJobTool } from "./matchJob";
import { buildGenerateCoverLetterTool } from "./generateCoverLetter";
import { buildGenerateCvTool } from "./generateCv";
import {
  buildAddNoteTool,
  buildGetNotesTool,
  buildUpdateNoteTool,
} from "./notes";

// The three nested tools deliberately break the "a tool touches neither the
// route nor provider resolution" rule: they run their own generation, so they
// need the resolved model and the stream writer.
export function buildAgentTools(ctx: {
  userId: string;
  pastedText?: string;
  pageContext?: PageContext;
  model: LanguageModel;
  provider: string;
  modelName: string;
  writer: UIMessageStreamWriter;
  nestedGuard: NestedGenerationGuard;
}): ToolSet {
  return {
    add_job: buildAddJobTool(ctx.userId, ctx.pastedText),
    fetch_job_url: buildFetchJobUrlTool(),
    get_resume: buildGetResumeTool(ctx.userId, ctx.pageContext?.resumeId),
    review_resume: buildReviewResumeTool({
      userId: ctx.userId,
      pageResumeId: ctx.pageContext?.resumeId,
      model: ctx.model,
      provider: ctx.provider,
      modelName: ctx.modelName,
      writer: ctx.writer,
      guard: ctx.nestedGuard,
    }),
    match_job: buildMatchJobTool({
      userId: ctx.userId,
      pageJobId: ctx.pageContext?.jobId,
      model: ctx.model,
      provider: ctx.provider,
      modelName: ctx.modelName,
      writer: ctx.writer,
      guard: ctx.nestedGuard,
    }),
    generate_cover_letter: buildGenerateCoverLetterTool({
      userId: ctx.userId,
      pageJobId: ctx.pageContext?.jobId,
      model: ctx.model,
      provider: ctx.provider,
      modelName: ctx.modelName,
      writer: ctx.writer,
      guard: ctx.nestedGuard,
    }),
    generate_cv: buildGenerateCvTool({
      userId: ctx.userId,
      pageJobId: ctx.pageContext?.jobId,
      model: ctx.model,
      provider: ctx.provider,
      modelName: ctx.modelName,
      writer: ctx.writer,
      guard: ctx.nestedGuard,
    }),
    get_notes: buildGetNotesTool({
      userId: ctx.userId,
      pageJobId: ctx.pageContext?.jobId,
    }),
    add_note: buildAddNoteTool({
      userId: ctx.userId,
      pageJobId: ctx.pageContext?.jobId,
    }),
    update_note: buildUpdateNoteTool({
      userId: ctx.userId,
      pageJobId: ctx.pageContext?.jobId,
    }),
  };
}

export {
  buildAddJobTool,
  buildFetchJobUrlTool,
  buildGetResumeTool,
  buildReviewResumeTool,
  buildMatchJobTool,
  buildGenerateCoverLetterTool,
  buildGenerateCvTool,
  buildGetNotesTool,
  buildAddNoteTool,
  buildUpdateNoteTool,
};
