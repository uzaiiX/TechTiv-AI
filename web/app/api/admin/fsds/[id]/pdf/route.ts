import { NextResponse } from "next/server";
import { WorkerUnavailableError } from "@/lib/documents/render-blueprint-pdf";
import { renderFsdDocumentPdfViaWorker } from "@/lib/documents/render-fsd-pdf";
import { requireAdminApi } from "@/lib/leads-api";
import { prisma } from "@/lib/prisma";

type RouteContext = { params: Promise<{ id: string }> };

export async function GET(_request: Request, context: RouteContext) {
  const auth = await requireAdminApi();
  if ("error" in auth && auth.error) return auth.error;

  const { id } = await context.params;
  const doc = await prisma.fsdDocument.findUnique({ where: { id } });
  if (!doc) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  try {
    const { bytes, filename } = await renderFsdDocumentPdfViaWorker(doc);
    return new NextResponse(Uint8Array.from(bytes), {
      headers: {
        "content-type": "application/pdf",
        "content-disposition": `inline; filename="${filename}"`,
        "cache-control": "no-store",
      },
    });
  } catch (error) {
    if (error instanceof WorkerUnavailableError) {
      return NextResponse.json(
        { error: "PDF worker is unavailable. Start the backend worker and try again." },
        { status: 503 },
      );
    }
    const message = error instanceof Error ? error.message : "PDF failed";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
