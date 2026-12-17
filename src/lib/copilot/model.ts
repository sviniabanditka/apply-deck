import type { AgentRuntimeSettingsView } from "@/models/workflow.model";

export const BUILTIN_PROVIDERS = [
  "ollama",
  "openai",
  "deepseek",
  "openrouter",
  "gemini",
] as const;

export interface ResolvedCopilotRun {
  runtimeId: "builtin" | "opencode";
  /** Bare model name for builtin; "provider/model" for OpenCode. */
  model?: string;
  /** Provider override for the builtin runtime. */
  provider?: string;
}

// A copilot model string is "provider/model" (the model part may itself
// contain slashes, e.g. openrouter/openai/gpt-4o). Anything without a known
// provider prefix is treated as a bare model name for the current provider.
export function parseCopilotModel(model: string): {
  provider?: string;
  model?: string;
} {
  const trimmed = model.trim();
  if (!trimmed) return {};
  const slash = trimmed.indexOf("/");
  if (slash > 0) {
    const candidate = trimmed.slice(0, slash);
    if ((BUILTIN_PROVIDERS as readonly string[]).includes(candidate)) {
      return { provider: candidate, model: trimmed.slice(slash + 1) };
    }
  }
  return { model: trimmed };
}

// Interview model resolution: the copilot-specific runtime/model win when set,
// otherwise the global workflow runtime settings apply unchanged.
export function resolveCopilotRun(
  view: AgentRuntimeSettingsView,
): ResolvedCopilotRun {
  const runtimeId =
    view.copilotRuntime === "builtin" || view.copilotRuntime === "opencode"
      ? view.copilotRuntime
      : view.runtime;

  if (runtimeId === "opencode") {
    return {
      runtimeId,
      model: view.copilotModel || view.opencodeModel || undefined,
    };
  }

  const parsed = view.copilotModel
    ? parseCopilotModel(view.copilotModel)
    : {};
  return { runtimeId, model: parsed.model, provider: parsed.provider };
}

export function copilotModelLabel(
  resolved: ResolvedCopilotRun,
  resultModel?: string,
  fallbackProvider?: string,
): string {
  if (resultModel) return resultModel;
  if (resolved.runtimeId === "opencode") {
    return resolved.model || "opencode (server default)";
  }
  const provider = resolved.provider || fallbackProvider || "builtin";
  return resolved.model ? `${provider}/${resolved.model}` : `${provider} (settings model)`;
}
