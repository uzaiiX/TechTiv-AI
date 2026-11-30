import { NextResponse } from "next/server";
import {
  filtersFromSearchParams,
  isReportSlug,
  runReport,
} from "@/lib/admin/reports";
import {
  reportFilename,
  toCsv,
  toXlsx,
} from "@/lib/admin/reports/export";
import { WorkerUnavailableError } from "@/lib/documents/render-blueprint-pdf";
import { renderAdminReportPdfViaWorker } from "@/lib/documents/render-admin-report-pdf";
import { requireAdminApi } from "@/lib/leads-api";

type RouteContext = { params: Promise<{ slug: string }> };

export async function GET(request: Request, context: RouteContext) {
  const auth = await requireAdminApi();
  if ("error" in auth && auth.error) return auth.error;

  const { slug } = await context.params;
  if (!isReportSlug(slug)) {
    return NextResponse.json({ error: "Unknown report" }, { status: 404 });
  }

  const url = new URL(request.url);
  const format = (url.searchParams.get("format") || "json").toLowerCase();
  const filters = filtersFromSearchParams(url.searchParams);

  try {
    const result = await runReport(slug, filters);

    if (format === "csv") {
      const body = toCsv(result.columns, result.rows);
      return new NextResponse(body, {
        headers: {
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition": `attachment; filename="${reportFilename(slug, "csv")}"`,
        },
      });
    }

    if (format === "xlsx") {
      const buffer = await toXlsx(result.columns, result.rows, result.title);
      return new NextResponse(new Uint8Array(buffer), {
        headers: {
          "Content-Type":
            "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
          "Content-Disposition": `attachment; filename="${reportFilename(slug, "xlsx")}"`,
        },
      });
    }

    if (format === "pdf") {
      const from = url.searchParams.get("from");
      const to = url.searchParams.get("to");
      const { bytes, filename } = await renderAdminReportPdfViaWorker({
        report: result,
        from,
        to,
      });
      return new NextResponse(Buffer.from(bytes), {
        headers: {
          "Content-Type": "application/pdf",
          "Content-Disposition": `attachment; filename="${filename}"`,
          "Cache-Control": "no-store",
        },
      });
    }

    return NextResponse.json({ report: result });
  } catch (error) {
    console.error(`[admin/reports/${slug}]`, error);
    if (error instanceof WorkerUnavailableError) {
      return NextResponse.json(
        {
          error:
            "PDF worker is offline. Start the backend worker (npm run dev in backend/) and try again.",
        },
        { status: 503 },
      );
    }
    const message =
      error instanceof Error ? error.message : "Could not run report";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
