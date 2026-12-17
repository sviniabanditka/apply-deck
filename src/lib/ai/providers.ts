import { resolveApiKey } from "@/lib/api-key-resolver";
import { PROVIDER_REGISTRY } from "@/lib/ai/provider-registry";
import { PROVIDER_FACTORIES } from "@/lib/ai/provider-registry.server";
import { resolveOpencodeOptions } from "@/lib/agent/runtime/settings";
import { createOpencodeRuntime } from "@/lib/agent/runtime/opencode";
import { createOpencodeLanguageModel } from "@/lib/ai/opencode-model";

export type ProviderType =
  | "openai"
  | "ollama"
  | "deepseek"
  | "openrouter"
  | "gemini"
  | "opencode";

export async function getModel(
  provider: ProviderType,
  modelName: string,
  userId?: string,
) {
  const entry = PROVIDER_REGISTRY[provider];
  if (!entry) throw new Error(`Unknown AI provider: ${provider}`);

  // OpenCode is a session API, not an AI SDK provider: adapt its runtime to
  // the LanguageModel surface so existing callers keep working.
  if (provider === "opencode") {
    if (!userId) {
      throw new Error("OpenCode provider requires a signed-in user");
    }
    const options = await resolveOpencodeOptions(userId);
    const runtime = createOpencodeRuntime({
      ...options,
      directory: process.env.OPENCODE_DIRECTORY || process.cwd(),
    });
    return createOpencodeLanguageModel(runtime, modelName);
  }

  const factory = PROVIDER_FACTORIES[provider];
  if (!factory) throw new Error(`No factory for provider: ${provider}`);

  const credential = await resolveApiKey(userId, provider);
  if (!credential)
    throw new Error(`${entry.displayName} credential not configured`);

  return factory(credential, modelName);
}
