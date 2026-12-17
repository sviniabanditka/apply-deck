// Live check of the OpenCode adapter's text-tool-calling bridge against a
// running OpenCode server (the compose one on :4096 or a local one):
//
//   OPENCODE_BASE_URL=http://127.0.0.1:4096 \
//   OPENCODE_PASSWORD=change-me-opencode-password \
//   OPENCODE_MODEL=opencode/muse-ember-1.1-free \
//   npx ts-node --transpile-only --skipProject \
//     --compilerOptions '{"module":"commonjs","target":"ES2020","esModuleInterop":true,"moduleResolution":"node","types":["node"]}' \
//     scripts/test-opencode-tools.ts
import { streamText, tool, stepCountIs } from "ai";
import { z } from "zod";
import { createOpencodeRuntime } from "../src/lib/agent/runtime/opencode";
import { createOpencodeLanguageModel } from "../src/lib/ai/opencode-model";

async function main() {
  const runtime = createOpencodeRuntime({
    baseUrl: process.env.OPENCODE_BASE_URL || "http://127.0.0.1:4096",
    token: process.env.OPENCODE_PASSWORD
      ? `basic:${process.env.OPENCODE_PASSWORD}`
      : undefined,
    directory: "/tmp",
  });
  const model = createOpencodeLanguageModel(
    runtime,
    process.env.OPENCODE_MODEL || "opencode/muse-ember-1.1-free",
  );

  let toolCalls = 0;
  const result = streamText({
    model,
    system: "You are a concise tool-using assistant.",
    prompt:
      "Use the echo tool with value 'hello world', then answer with the echoed result.",
    tools: {
      echo: tool({
        description: "Echo a value back in upper case",
        inputSchema: z.object({ value: z.string() }),
        execute: async ({ value }) => {
          toolCalls++;
          return { echoed: value.toUpperCase() };
        },
      }),
    },
    stopWhen: stepCountIs(4),
  });

  const text = await result.text;
  console.log("toolCalls:", toolCalls);
  console.log("answer:", text);
  console.log("steps:", (await result.steps).length);
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
