import { NextResponse } from "next/server";
import { getCurrentUser } from "@/utils/user.utils";
import prisma from "@/lib/db";
import { readDocumentPdf } from "@/lib/documentFiles";
import { log } from "@/lib/telemetry";

// Serves a generated document PDF to its owner only.
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await params;
  const document = await prisma.applicationDocument.findFirst({
    where: { id, userId: user.id },
    select: { title: true, pdfPath: true },
  });

  if (!document?.pdfPath) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  try {
    const bytes = await readDocumentPdf(document.pdfPath);
    return new NextResponse(new Uint8Array(bytes), {
      headers: {
        "content-type": "application/pdf",
        "content-disposition": `inline; filename="${document.title.replace(/[^a-zA-Z0-9._ -]/g, "_")}.pdf"`,
      },
    });
  } catch (error) {
    log.error("[Documents] Failed to read PDF", { error: String(error) });
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }
}
