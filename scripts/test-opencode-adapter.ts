// Live smoke test for the OpenCode adapter against a running server:
//
//   OPENCODE_BASE_URL=http://127.0.0.1:49374 \
//   OPENCODE_MODEL=opencode-go/muse-ember-1.1-free \
//   npx ts-node --skipProject \
//     --compilerOptions '{"module":"commonjs","target":"ES2020","esModuleInterop":true,"moduleResolution":"node","types":["node"]}' \
//     scripts/test-opencode-adapter.ts
//
// With a managed local service the password is discovered from
// ~/.config/opencode/service.json automatically; otherwise pass the token
// via OPENCODE_TOKEN.
import { createOpencodeRuntime } from "../src/lib/agent/runtime/opencode";

async function main() {
  const baseUrl = process.env.OPENCODE_BASE_URL || "http://127.0.0.1:4096";
  const model = process.env.OPENCODE_MODEL || undefined;
  const runtime = createOpencodeRuntime({
    baseUrl,
    token: process.env.OPENCODE_TOKEN,
    directory: process.cwd(),
  });

  const models = await runtime.listModels();
  console.log(`models: ${models.length}`);
  for (const entry of models.slice(0, 5)) {
    console.log(`  ${entry.id} (${entry.name})`);
  }

  const result = await runtime.run({
    system: "Reply concisely.",
    prompt: "Reply with exactly: ADAPTER-OK",
    model,
  });
  console.log(`answer: ${result.text.slice(0, 200)}`);
  console.log(`model: ${result.model ?? "(server default)"}`);
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
