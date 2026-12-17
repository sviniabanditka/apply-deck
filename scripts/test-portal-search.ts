// Live smoke test for a portal provider:
//
//   PORTAL=dou KEYWORDS="PHP" LIMIT=3 \
//   npx ts-node --transpile-only --skipProject \
//     --compilerOptions '{"module":"commonjs","target":"ES2020","esModuleInterop":true,"moduleResolution":"node","types":["node"]}' \
//     scripts/test-portal-search.ts
import { PORTAL_PROVIDERS } from "../src/lib/scraper/portals";

async function main() {
  const board = process.env.PORTAL || "dou";
  const provider = PORTAL_PROVIDERS[board as keyof typeof PORTAL_PROVIDERS];
  if (!provider) {
    console.error(`unknown portal: ${board}`);
    process.exit(1);
  }

  const result = await provider.search([
    {
      keywords: process.env.KEYWORDS || "PHP",
      limit: Number(process.env.LIMIT || 3),
      jobageDays: 30,
    },
  ]);

  console.log(`${board}: ${result.jobs.length} jobs, ${result.errors.length} errors`);
  for (const job of result.jobs.slice(0, 3)) {
    console.log(`- ${job.title} @ ${job.company || "?"} (${job.location || "?"})`);
    console.log(`  ${job.url}`);
    console.log(`  desc: ${job.description.slice(0, 120).replace(/\s+/g, " ")}`);
  }
  for (const error of result.errors) {
    console.log(`error[${error.token}]: ${error.reason}`);
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
