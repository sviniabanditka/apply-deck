import { tool } from "ai";
import { z } from "zod";
import { AGENT_TOOL_DESCRIPTIONS } from "@/lib/agent/prompt";
import { fetchJobPage } from "@/lib/agent/fetchPage";

// Read-only URL fetch for the chat: lets the model open a job posting the
// user linked, instead of asking them to paste it. Nothing is written.
export const AgentFetchJobUrlSchema = z.object({
  url: z
    .string()
    .url()
    .describe("The full http(s) URL of the job posting or career page to open."),
});

export function buildFetchJobUrlTool() {
  return tool({
    description: AGENT_TOOL_DESCRIPTIONS.fetch_job_url,
    inputSchema: AgentFetchJobUrlSchema,
    execute: async ({ url }) => fetchJobPage(url),
  });
}
