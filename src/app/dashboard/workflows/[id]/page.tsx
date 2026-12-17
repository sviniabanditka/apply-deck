import WorkflowRunDetail from "@/components/workflows/WorkflowRunDetail";

export default async function WorkflowRunPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return (
    <div className="col-span-3">
      <WorkflowRunDetail runId={id} />
    </div>
  );
}
