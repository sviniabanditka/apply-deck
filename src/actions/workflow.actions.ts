"use server";
import { z } from "zod";
import prisma from "@/lib/db";
import { handleError } from "@/lib/utils";
import { requireUser } from "./shared";
import { revalidatePath } from "next/cache";
import {
  AgentRuntimeSettingsSchema,
  WorkflowRunInputSchema,
} from "@/models/workflow.schema";
import {
  AgentRuntimeSettingsView,
  WorkflowId,
  WorkflowRunData,
} from "@/models/workflow.model";
import type { ActionResult } from "@/models/action.model";
import { getWorkflow } from "@/lib/workflows/registry";
import {
  getAgentRuntime,
  getAgentRuntimeSettings,
  saveAgentRuntimeSettings,
} from "@/lib/agent/runtime";
import { getCandidateProfile } from "./candidateProfile.actions";

type WorkflowRunRow = {
  id: string;
  workflow: string;
  runtime: string;
  model: string | null;
  status: string;
  input: string;
  output: string | null;
  log: string;
  error: string | null;
  startedAt: Date;
  completedAt: Date | null;
};

const parseJson = (value: string | null, fallback: unknown) => {
  if (!value) return fallback;
  try {
    return JSON.parse(value);
  } catch {
    return fallback;
  }
};

const toRunData = (row: WorkflowRunRow): WorkflowRunData => ({
  id: row.id,
  workflow: row.workflow as WorkflowId,
  runtime: row.runtime === "opencode" ? "opencode" : "builtin",
  model: row.model,
  status:
    row.status === "completed"
      ? "completed"
      : row.status === "failed"
        ? "failed"
        : "running",
  input: parseJson(row.input, {}),
  output: parseJson(row.output, null) as Record<string, unknown> | null,
  log: row.log,
  error: row.error,
  startedAt: row.startedAt,
  completedAt: row.completedAt,
});

// Runs a workflow synchronously and records it. The WorkflowRun row is written
// before the model call and updated after it, so a crash still leaves a trace.
export const runWorkflow = async (
  rawInput: z.input<typeof WorkflowRunInputSchema>,
): Promise<ActionResult<WorkflowRunData>> => {
  try {
    const user = await requireUser();
    const { workflow: workflowId, input } =
      WorkflowRunInputSchema.parse(rawInput);
    const workflow = getWorkflow(workflowId);
    const parsedInput = workflow.inputSchema.parse(input);

    const runtime = await getAgentRuntime(user.id);
    const settings = await getAgentRuntimeSettings(user.id);
    const model =
      settings.runtime === "opencode"
        ? settings.opencodeModel || undefined
        : undefined;

    const run = await prisma.workflowRun.create({
      data: {
        userId: user.id,
        workflow: workflowId,
        runtime: runtime.id,
        status: "running",
        input: JSON.stringify(parsedInput),
      },
    });

    try {
      const profileResult = await getCandidateProfile();
      const profile = profileResult.success
        ? (profileResult.data ?? null)
        : null;

      const { system, prompt } = workflow.buildPrompt(parsedInput, { profile });
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 10 * 60 * 1000);

      let output: unknown;
      let logText: string;
      let usedModel = model;
      try {
        if (workflow.execute) {
          const execution = await workflow.execute(parsedInput, {
            runtime,
            model,
            profile,
            signal: controller.signal,
          });
          output = execution.output;
          logText = execution.log;
        } else {
          const result = await runtime.run({
            system,
            prompt,
            model,
            signal: controller.signal,
          });
          usedModel = result.model ?? model;
          output = workflow.parseOutput(result.text);
          logText = result.text;
        }
      } finally {
        clearTimeout(timeout);
      }

      const updated = await prisma.workflowRun.update({
        where: { id: run.id },
        data: {
          status: "completed",
          model: usedModel ?? null,
          output: JSON.stringify(output),
          log: logText,
          completedAt: new Date(),
        },
      });

      revalidatePath("/dashboard/workflows");
      return { success: true, data: toRunData(updated as WorkflowRunRow) };
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      await prisma.workflowRun
        .update({
          where: { id: run.id },
          data: { status: "failed", error: message, completedAt: new Date() },
        })
        .catch(() => {});
      return handleError(error, "Workflow failed.");
    }
  } catch (error) {
    if (error instanceof z.ZodError) {
      return {
        success: false,
        message: error.issues.map((issue) => issue.message).join("; "),
      };
    }
    return handleError(error, "Workflow failed.");
  }
};

export const listWorkflowRuns = async (
  limit = 20,
): Promise<ActionResult<WorkflowRunData[]>> => {
  try {
    const user = await requireUser();
    const rows = await prisma.workflowRun.findMany({
      where: { userId: user.id },
      orderBy: { startedAt: "desc" },
      take: Math.min(Math.max(limit, 1), 100),
    });
    return {
      success: true,
      data: rows.map((row) => toRunData(row as WorkflowRunRow)),
    };
  } catch (error) {
    return handleError(error, "Failed to load workflow runs.");
  }
};

export const getWorkflowRun = async (
  id: string,
): Promise<ActionResult<WorkflowRunData>> => {
  try {
    const user = await requireUser();
    const row = await prisma.workflowRun.findFirst({
      where: { id, userId: user.id },
    });
    if (!row) return { success: false, message: "Workflow run not found." };
    return { success: true, data: toRunData(row as WorkflowRunRow) };
  } catch (error) {
    return handleError(error, "Failed to load the workflow run.");
  }
};

export const getRuntimeSettings = async (): Promise<
  ActionResult<AgentRuntimeSettingsView>
> => {
  try {
    const user = await requireUser();
    return { success: true, data: await getAgentRuntimeSettings(user.id) };
  } catch (error) {
    return handleError(error, "Failed to load runtime settings.");
  }
};

export const saveRuntimeSettings = async (input: {
  runtime: "builtin" | "opencode";
  opencodeBaseUrl: string;
  opencodeModel: string;
  opencodeToken?: string;
}): Promise<ActionResult<AgentRuntimeSettingsView>> => {
  try {
    const user = await requireUser();
    const parsed = AgentRuntimeSettingsSchema.parse(input);
    // The workflow settings form does not edit the interview model: keep
    // whatever the copilot override currently is.
    const current = await getAgentRuntimeSettings(user.id);
    const data = await saveAgentRuntimeSettings(user.id, {
      ...parsed,
      copilotRuntime: current.copilotRuntime,
      copilotModel: current.copilotModel,
    });
    revalidatePath("/dashboard/workflows");
    return { success: true, data };
  } catch (error) {
    return handleError(error, "Failed to save runtime settings.");
  }
};

export const listRuntimeModels = async (
  runtimeOverride?: "builtin" | "opencode",
): Promise<
  ActionResult<{ id: string; name: string; provider?: string }[]>
> => {
  try {
    const user = await requireUser();
    const runtime = await getAgentRuntime(user.id, runtimeOverride);
    return { success: true, data: await runtime.listModels() };
  } catch (error) {
    return handleError(error, "Failed to list models from the runtime.");
  }
};
