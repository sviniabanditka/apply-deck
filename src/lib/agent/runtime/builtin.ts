import { generateText } from "ai";
import prisma from "@/lib/db";
import { getModel, type ProviderType } from "@/lib/ai/providers";
import { defaultUserSettings } from "@/models/userSettings.model";
import type { AgentRuntime } from "./types";

const readAiSettings = async (userId: string) => {
  const row = await prisma.userSettings.findUnique({ where: { userId } });
  if (!row) return defaultUserSettings.ai;
  try {
    const parsed = JSON.parse(row.settings || "{}");
    return { ...defaultUserSettings.ai, ...parsed.ai };
  } catch {
    return defaultUserSettings.ai;
  }
};

// Uses the providers the app already ships (Ollama/OpenAI/Gemini/DeepSeek/
// OpenRouter) with the model picked in Settings > AI Settings.
export const createBuiltinRuntime = (userId: string): AgentRuntime => ({
  id: "builtin",

  async listModels() {
    // The built-in runtime's model comes from the user's AI settings, not
    // from a remote catalog, so there is nothing extra to list here.
    return [];
  },

  async run({ system, prompt, model, provider: providerOverride, signal }) {
    const ai = await readAiSettings(userId);
    const provider = (providerOverride || ai.provider) as ProviderType;
    const modelName = model || ai.model;

    if (!modelName) {
      throw new Error(
        "No model selected. Pick one in Settings > AI Settings, or connect an OpenCode server.",
      );
    }

    const languageModel = await getModel(provider, modelName, userId);
    const result = await generateText({
      model: languageModel,
      system,
      prompt,
      temperature: 0.2,
      abortSignal: signal,
    });

    return { text: result.text, model: `${provider}/${modelName}` };
  },
});
