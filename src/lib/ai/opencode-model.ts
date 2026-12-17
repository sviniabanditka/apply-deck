import type { AgentRuntime } from "@/lib/agent/runtime/types";

// Adapts an agent runtime (an OpenCode session) to the Vercel AI SDK
// LanguageModel surface, so existing generateText/streamText callers —
// automation matching, agent tools, resume import — work unchanged when the
// selected provider is OpenCode. The session is a prompt-in/text-out API, so
// tool definitions are injected into the prompt and a JSON convention is
// parsed back into language-model tool-call parts.

type PromptMessage = {
  role: string;
  content?: unknown;
};

const toolOutputText = (output: any): string => {
  if (!output) return "";
  if (typeof output === "string") return output;
  if (typeof output.value === "string") return output.value;
  if (output.value !== undefined) return JSON.stringify(output.value);
  if (output.reason) return `denied: ${output.reason}`;
  return JSON.stringify(output);
};

const flattenPart = (part: any): string => {
  if (typeof part === "string") return part;
  if (!part || typeof part !== "object") return "";
  if (part.type === "text" && typeof part.text === "string") return part.text;
  if (part.type === "tool-call") {
    const input =
      typeof part.input === "string" ? part.input : JSON.stringify(part.input ?? {});
    return `[tool call ${part.toolName} id=${part.toolCallId} input=${input}]`;
  }
  if (part.type === "tool-result") {
    return `[tool result ${part.toolName} id=${part.toolCallId}: ${toolOutputText(
      part.output,
    )}]`;
  }
  return "";
};

export function flattenSdkPrompt(prompt: unknown): {
  system: string;
  prompt: string;
} {
  const messages = Array.isArray(prompt) ? (prompt as PromptMessage[]) : [];
  const flattenContent = (content: unknown): string => {
    if (typeof content === "string") return content;
    if (!Array.isArray(content)) return "";
    return content
      .map(flattenPart)
      .filter(Boolean)
      .join("\n");
  };
  const system = messages
    .filter((message) => message.role === "system")
    .map((message) => flattenContent(message.content))
    .filter(Boolean)
    .join("\n");
  const rest = messages
    .filter((message) => message.role !== "system")
    .map((message) => {
      const body = flattenContent(message.content);
      if (message.role === "tool") return `tool result: ${body}`;
      if (message.role === "assistant" && !body.startsWith("[")) {
        return `assistant: ${body}`;
      }
      return `${message.role}: ${body}`;
    })
    .filter((line) => line.trim() !== "user:")
    .join("\n");
  return { system, prompt: rest };
}

interface FunctionToolLike {
  type?: string;
  name?: string;
  description?: string;
  inputSchema?: unknown;
}

export function extractFunctionTools(
  tools: unknown,
): { name: string; description: string; inputSchema: unknown }[] {
  if (!Array.isArray(tools)) return [];
  return (tools as FunctionToolLike[])
    .filter((entry) => entry && typeof entry.name === "string")
    .map((entry) => ({
      name: entry.name as string,
      description: entry.description ?? "",
      inputSchema: entry.inputSchema ?? {},
    }));
}

export function buildToolsPrompt(tools: unknown): string {
  const fnTools = extractFunctionTools(tools);
  if (fnTools.length === 0) return "";
  const definitions = fnTools
    .map(
      (entry) =>
        `- ${entry.name}: ${entry.description}\n  input schema: ${JSON.stringify(
          entry.inputSchema,
        )}`,
    )
    .join("\n");

  return [
    "## Tool calling",
    "You can call the tools listed below. When a tool is needed, reply with ONLY a single JSON object and no other text:",
    '{"tool":"<tool_name>","input":{...}}',
    'To call several tools at once reply with: {"tool_calls":[{"tool":"<tool_name>","input":{...}}]}',
    "Use only listed tool names, and make input match the tool's schema. Do not invent tool results: the app runs the tool and returns the result in the next message. If no tool is needed, answer in plain text and never output a JSON object with a tool field.",
    "Tools:",
    definitions,
  ].join("\n");
}

export interface ParsedToolCall {
  toolName: string;
  input: Record<string, unknown>;
}

function normalizeToolCall(
  item: any,
  allowed: Set<string>,
): ParsedToolCall | null {
  if (!item || typeof item !== "object" || Array.isArray(item)) return null;
  let name: unknown = item.tool ?? item.toolName ?? item.name;
  let rawInput: unknown =
    item.input ??
    item.arguments ??
    item.args ??
    item.parameters ??
    item.params;

  if (!name && item.function) {
    if (typeof item.function === "string") name = item.function;
    else if (item.function && typeof item.function === "object") {
      name = item.function.name ?? item.function.tool;
      rawInput = rawInput ?? item.function.arguments ?? item.function.input;
    }
  } else if (typeof name === "object" && name) {
    rawInput = rawInput ?? (name as any).input ?? (name as any).arguments;
    name = (name as any).name ?? (name as any).tool;
  }

  if (typeof name !== "string" || !allowed.has(name)) return null;

  let input: unknown = rawInput;
  if (typeof input === "string") {
    const trimmed = input.trim();
    if (!trimmed) input = {};
    else {
      try {
        input = JSON.parse(trimmed);
      } catch {
        return null;
      }
    }
  }
  if (input === undefined || input === null) input = {};
  if (typeof input !== "object" || Array.isArray(input)) return null;
  return { toolName: name, input: input as Record<string, unknown> };
}

function balancedJsonAt(text: string, start: number): string | null {
  let depth = 0;
  let quote: string | null = null;
  let escaped = false;
  for (let i = start; i < text.length; i++) {
    const ch = text[i];
    if (quote) {
      if (escaped) escaped = false;
      else if (ch === "\\") escaped = true;
      else if (ch === quote) quote = null;
      continue;
    }
    if (ch === '"') quote = ch;
    else if (ch === "{") depth++;
    else if (ch === "}") {
      depth--;
      if (depth === 0) return text.slice(start, i + 1);
    }
  }
  return null;
}

// Reads a tool call out of a plain-text model reply. Supports a single
// {"tool","input"} object, a {"tool_calls":[...]} envelope and the common
// {"name","arguments"} / OpenAI function-call shapes, whether bare or inside
// a markdown code fence or surrounded by short prose.
export function parseToolCallsFromText(
  text: string,
  toolNames: string[],
): ParsedToolCall[] {
  const allowed = new Set(toolNames);
  if (allowed.size === 0) return [];

  const candidates: any[] = [];
  const cleaned = text.replace(/```(?:json)?/gi, " ");
  let index = cleaned.indexOf("{");
  while (index !== -1) {
    const json = balancedJsonAt(cleaned, index);
    if (json) {
      try {
        candidates.push(JSON.parse(json));
      } catch {
        // Not JSON at this brace; keep scanning after it.
      }
    }
    index = cleaned.indexOf("{", index + 1);
  }

  const calls: ParsedToolCall[] = [];
  for (const candidate of candidates) {
    if (Array.isArray(candidate)) {
      for (const entry of candidate) {
        const call = normalizeToolCall(entry, allowed);
        if (call) calls.push(call);
      }
      if (calls.length > 0) return calls;
      continue;
    }
    if (!candidate || typeof candidate !== "object") continue;

    const list = candidate.tool_calls ?? candidate.toolCalls ?? candidate.calls;
    if (Array.isArray(list)) {
      const nested = list
        .map((entry) => normalizeToolCall(entry, allowed))
        .filter((entry): entry is ParsedToolCall => Boolean(entry));
      if (nested.length > 0) return nested;
    }
    const single = normalizeToolCall(candidate, allowed);
    if (single) return [single];
  }
  return [];
}

const usage = (): any => ({
  inputTokens: 0,
  outputTokens: 0,
  totalTokens: 0,
});

export function createOpencodeLanguageModel(
  runtime: Pick<AgentRuntime, "run">,
  modelId: string,
) {
  const run = async (options: any) => {
    const { system, prompt } = flattenSdkPrompt(options?.prompt ?? []);
    const toolsBlock = buildToolsPrompt(options?.tools);
    const fullSystem = toolsBlock ? `${system}\n\n${toolsBlock}` : system;
    const result = await runtime.run({
      system: fullSystem,
      prompt,
      model: modelId || undefined,
      signal: options?.abortSignal,
    });
    return result.text;
  };

  const toolNamesOf = (options: any): string[] =>
    extractFunctionTools(options?.tools).map((entry) => entry.name);

  return {
    specificationVersion: "v2",
    provider: "opencode",
    modelId: modelId || "opencode",
    defaultObjectGenerationMode: "json",
    supportsStructuredOutputs: false,

    async doGenerate(options: any) {
      const text = await run(options);
      const calls = parseToolCallsFromText(text, toolNamesOf(options));
      if (calls.length > 0) {
        return {
          content: calls.map((call, index) => ({
            type: "tool-call",
            toolCallId: `call_${Date.now()}_${index}`,
            toolName: call.toolName,
            input: JSON.stringify(call.input),
          })),
          finishReason: "tool-calls",
          usage: usage(),
          warnings: [],
        };
      }
      return {
        content: [{ type: "text", text }],
        finishReason: "stop",
        usage: usage(),
        warnings: [],
      };
    },

    async doStream(options: any) {
      const text = await run(options);
      const calls = parseToolCallsFromText(text, toolNamesOf(options));
      const stream = new ReadableStream({
        start(controller) {
          controller.enqueue({ type: "stream-start", warnings: [] });
          if (calls.length > 0) {
            calls.forEach((call, index) => {
              const id = `call_${Date.now()}_${index}`;
              const input = JSON.stringify(call.input);
              controller.enqueue({
                type: "tool-input-start",
                id,
                toolName: call.toolName,
              });
              controller.enqueue({
                type: "tool-input-delta",
                id,
                delta: input,
              });
              controller.enqueue({ type: "tool-input-end", id });
              controller.enqueue({
                type: "tool-call",
                toolCallId: id,
                toolName: call.toolName,
                input,
              });
            });
            controller.enqueue({
              type: "finish",
              finishReason: "tool-calls",
              usage: usage(),
            });
          } else {
            controller.enqueue({ type: "text-start", id: "opencode-text" });
            controller.enqueue({
              type: "text-delta",
              id: "opencode-text",
              delta: text,
            });
            controller.enqueue({ type: "text-end", id: "opencode-text" });
            controller.enqueue({
              type: "finish",
              finishReason: "stop",
              usage: usage(),
            });
          }
          controller.close();
        },
      });
      return { stream };
    },
  } as any;
}
