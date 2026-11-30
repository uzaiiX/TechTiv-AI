import { NextResponse } from "next/server";
import { renderBillingDocumentPdfViaWorker } from "@/lib/documents/render-billing-pdf";
import { WorkerUnavailableError } from "@/lib/documents/render-blueprint-pdf";
import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/session";

type RouteContext = {
  params: Promise<{ id: string }>;
};

export async function GET(_request: Request, context: RouteContext) {
  try {
    const session = await getSession();
    if (!session?.user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { id } = await context.params;
    const email = session.user.email.trim().toLowerCase();

    const doc = await prisma.billingDocument.findFirst({
      where: {
        id,
        email,
        status: "ISSUED",
      },
    });

    if (!doc) {
      return NextResponse.json({ error: "Document not found" }, { status: 404 });
    }

    const { bytes, filename } = await renderBillingDocumentPdfViaWorker(doc);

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
      console.error("[api/billing/documents/pdf] worker unavailable:", error);
      return NextResponse.json(
        {
          error:
            "PDF service is temporarily unavailable. Start the worker and try again.",
        },
        { status: 503 },
      );
    }

    console.error("[api/billing/documents/pdf] failed:", error);
    return NextResponse.json(
      { error: "Failed to generate PDF" },
      { status: 500 },
    );
  }
}
