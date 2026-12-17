import DocumentDetail from "@/components/documents/DocumentDetail";

export default async function DocumentPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return (
    <div className="col-span-3">
      <DocumentDetail documentId={id} />
    </div>
  );
}
