import type { WorkflowRuntimeId } from "@/models/workflow.model";

export interface RuntimeModel {
  id: string;
  name: string;
  provider?: string;
}

export interface RuntimeRunInput {
  system: string;
  prompt: string;
  /** Model override; when absent the runtime uses its configured default. */
  model?: string;
  /** Built-in runtime only: provider override ("ollama", "openai", ...). */
  provider?: string;
  signal?: AbortSignal;
}

export interface RuntimeRunResult {
  text: string;
  model?: string;
}

// The seam between the workflow layer and whatever actually generates text:
// the app's own AI SDK providers, or an OpenCode server using the user's
// subscription.
export interface AgentRuntime {
  id: WorkflowRuntimeId;
  listModels(): Promise<RuntimeModel[]>;
  run(input: RuntimeRunInput): Promise<RuntimeRunResult>;
}
