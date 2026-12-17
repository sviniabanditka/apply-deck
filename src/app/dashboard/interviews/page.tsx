import { Metadata } from "next";

import InterviewsContainer from "@/components/interviews/InterviewsContainer";
import CopilotContainer from "@/components/copilot/CopilotContainer";
import { getInterviewFilterOptions } from "@/actions/interview.actions";
import { getAllJobStageTypes } from "@/actions/jobStageType.actions";
import { getStatusList } from "@/actions/job.actions";

export const metadata: Metadata = {
  title: "Interviews | ApplyDeck",
};

// One interview workspace: your upcoming rounds on top, and the copilot
// (live suggestions, mock, debrief) for the selected job below. Arriving
// from a job page preselects that job (and stage) via query params; the
// copilot grounds its answers in the posting, submitted CV/CL, prep pack and
// earlier stages automatically.
async function Interviews({
  searchParams,
}: {
  searchParams: Promise<{ jobId?: string; stageId?: string }>;
}) {
  const [filters, stageTypes, statuses] = await Promise.all([
    getInterviewFilterOptions(),
    getAllJobStageTypes(),
    getStatusList(),
  ]);
  const { jobId, stageId } = await searchParams;

  return (
    <div className="col-span-3 grid gap-6">
      <InterviewsContainer
        rounds={filters?.rounds ?? []}
        companies={filters?.companies ?? []}
        stageTypes={stageTypes ?? []}
        jobStatuses={statuses ?? []}
      />
      <CopilotContainer initialJobId={jobId} initialStageId={stageId} />
    </div>
  );
}

export default Interviews;
