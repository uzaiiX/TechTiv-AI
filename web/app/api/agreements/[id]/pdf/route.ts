import { NextResponse } from "next/server";
import { renderAgreementDocumentPdfViaWorker } from "@/lib/documents/render-agreement-pdf";
import { WorkerUnavailableError } from "@/lib/documents/render-blueprint-pdf";
import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/session";

type RouteContext = { params: Promise<{ id: string }> };

export async function GET(_request: Request, context: RouteContext) {
  try {
    const session = await getSession();
    if (!session?.user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { id } = await context.params;
    const email = session.user.email.trim().toLowerCase();

    const doc = await prisma.agreementDocument.findFirst({
      where: {
        id,
        email,
        status: { in: ["SENT", "SIGNED_RECEIVED"] },
      },
    });

    if (!doc) {
      return NextResponse.json({ error: "Document not found" }, { status: 404 });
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
    console.error("[agreements/pdf]", error);
    return NextResponse.json({ error: "Failed to generate PDF" }, { status: 500 });
  }
}
