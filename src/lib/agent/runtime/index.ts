import { createBuiltinRuntime } from "./builtin";
import { createOpencodeRuntime } from "./opencode";
import {
  readStoredAgentSettings,
  resolveOpencodeOptions,
} from "./settings";
import type { AgentRuntime } from "./types";

export {
  getAgentRuntimeSettings,
  saveAgentRuntimeSettings,
  saveCopilotModelSettings,
} from "./settings";

// Which runtime a workflow run executes on, resolved per user. The optional
// `runtimeOverride` is how the copilot runs on its own selected runtime while
// sharing the same server URL/token settings.
export const getAgentRuntime = async (
  userId: string,
  runtimeOverride?: "builtin" | "opencode",
): Promise<AgentRuntime> => {
  const stored = await readStoredAgentSettings(userId);
  const runtimeId = runtimeOverride ?? stored.runtime;
  if (runtimeId === "opencode") {
    const options = await resolveOpencodeOptions(userId);
    return createOpencodeRuntime({
      ...options,
      directory: process.env.OPENCODE_DIRECTORY || process.cwd(),
    });
  }
  return createBuiltinRuntime(userId);
};
