import { redirect } from "next/navigation";

// The copilot now lives in the Interviews workspace.
export default async function CopilotRedirect({
  searchParams,
}: {
  searchParams: Promise<{ jobId?: string; stageId?: string }>;
}) {
  const { jobId, stageId } = await searchParams;
  const params = new URLSearchParams();
  if (jobId) params.set("jobId", jobId);
  if (stageId) params.set("stageId", stageId);
  const query = params.toString();
  redirect(`/dashboard/interviews${query ? `?${query}` : ""}`);
}
