import { NextResponse } from "next/server";
import { renderAgreementDocumentPdfViaWorker } from "@/lib/documents/render-agreement-pdf";
import { WorkerUnavailableError } from "@/lib/documents/render-blueprint-pdf";
import { requireAdminApi } from "@/lib/leads-api";
import { prisma } from "@/lib/prisma";

type RouteContext = { params: Promise<{ id: string }> };

export async function GET(_request: Request, context: RouteContext) {
  const auth = await requireAdminApi();
  if ("error" in auth && auth.error) return auth.error;

  try {
    const { id } = await context.params;
    const doc = await prisma.agreementDocument.findUnique({ where: { id } });
    if (!doc || doc.status === "VOID") {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }

    const { bytes, filename } = await renderAgreementDocumentPdfViaWorker(doc);
    return new NextResponse(Buffer.from(bytes), {
      status: 200,
      headers: {
        "content-type": "application/pdf",
        "content-disposition": `attachment; filename="${filename}"`,
        "cache-control": "private, no-store",
      },
    });
  } catch (error) {
    if (error instanceof WorkerUnavailableError) {
      return NextResponse.json(
        { error: "PDF service is temporarily unavailable." },
        { status: 503 },
      );
    }
    console.error("[admin/agreements/pdf]", error);
    return NextResponse.json({ error: "Failed to generate PDF" }, { status: 500 });
  }
}
