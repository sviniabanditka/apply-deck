// Shared types for the agent workflow shell: a runtime executes a workflow,
// a WorkflowRun is the durable record of one execution.

export type WorkflowId = "fit-evaluation" | "document";
export type WorkflowRuntimeId = "builtin" | "opencode";
export type WorkflowRunStatus = "running" | "completed" | "failed";

export interface WorkflowRunData {
  id: string;
  workflow: WorkflowId;
  runtime: WorkflowRuntimeId;
  model?: string | null;
  status: WorkflowRunStatus;
  input: Record<string, unknown>;
  output?: Record<string, unknown> | null;
  log: string;
  error?: string | null;
  startedAt: Date;
  completedAt?: Date | null;
}

export interface FitEvaluationResult {
  score: number;
  recommendation: "strong" | "good" | "partial" | "weak";
  summary: string;
  strengths: string[];
  gaps: string[];
}

// What the UI may see. The OpenCode token never leaves the server: the view
// carries only whether one is stored and its last 4 characters.
export interface AgentRuntimeSettings {
  runtime: WorkflowRuntimeId;
  opencodeBaseUrl: string;
  opencodeModel: string;
  /** Interview-only override; empty = follow the workflow runtime above. */
  copilotRuntime: "" | WorkflowRuntimeId;
  copilotModel: string;
}

export interface AgentRuntimeSettingsView extends AgentRuntimeSettings {
  hasOpencodeToken: boolean;
  opencodeTokenLast4?: string;
}

export const defaultAgentRuntimeSettings: AgentRuntimeSettings = {
  runtime: "builtin",
  opencodeBaseUrl: "http://127.0.0.1:4096",
  opencodeModel: "",
  copilotRuntime: "",
  copilotModel: "",
};
