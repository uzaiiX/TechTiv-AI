import { NextResponse } from "next/server";
import { getAnalysisForUser } from "@/lib/dashboard/analyses";
import {
  renderBlueprintPdfViaWorker,
  WorkerUnavailableError,
} from "@/lib/documents/render-blueprint-pdf";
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
    const detail = await getAnalysisForUser(
      id,
      session.user.id,
      session.user.email,
    );

    if (!detail) {
      return NextResponse.json({ error: "Analysis not found" }, { status: 404 });
    }

    if (detail.status !== "DONE" || !detail.proposal?.reportJson) {
      return NextResponse.json(
        { error: "Proposal PDF is not ready yet" },
        { status: 409 },
      );
    }

    const { bytes, filename } = await renderBlueprintPdfViaWorker(detail);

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
      console.error("[api/analysis/[id]/pdf] worker unavailable:", error);
      return NextResponse.json(
        {
          error:
            "PDF service is temporarily unavailable. Start the worker and try again.",
        },
        { status: 503 },
      );
    }

    console.error("[api/analysis/[id]/pdf] failed:", error);
    const detail =
      error instanceof Error ? error.message.slice(0, 400) : undefined;
    return NextResponse.json(
      {
        error: "Failed to generate PDF",
        detail,
        hint: "Open https://<your-worker>/health/pdf — chromium must be \"ok\". On Render free, deploy the worker as Docker using backend/Dockerfile.",
      },
      { status: 500 },
    );
  }
}
