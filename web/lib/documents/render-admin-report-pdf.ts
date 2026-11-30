import { WorkerUnavailableError } from "@/lib/documents/render-blueprint-pdf";
import { billingCompany } from "@/lib/billing/company";
import type { ReportResult } from "@/lib/admin/reports/types";

function workerBaseUrl(): string {
  const configured =
    process.env.WORKER_WAKE_URL?.trim() ||
    (process.env.NODE_ENV !== "production"
      ? "http://localhost:8080"
      : "");
  if (!configured) {
    throw new WorkerUnavailableError(
      "WORKER_WAKE_URL is not set — cannot render report PDFs",
    );
  }
  return configured.replace(/\/wake\/?$/, "").replace(/\/$/, "");
}

function reportNumber(slug: string, when = new Date()): string {
  const stamp = when.toISOString().slice(0, 10);
  return `RPT-${slug}-${stamp}`;
}

function periodLabel(from?: string | null, to?: string | null): string | undefined {
  if (!from && !to) return undefined;
  const a = from?.slice(0, 10) ?? "…";
  const b = to?.slice(0, 10) ?? "…";
  return `${a} → ${b}`;
}

export async function renderAdminReportPdfViaWorker(input: {
  report: ReportResult;
  from?: string | null;
  to?: string | null;
}): Promise<{ bytes: Uint8Array; filename: string }> {
  const company = billingCompany();
  const number = reportNumber(input.report.slug);
  const rows = input.report.rows.map((row) => {
    const next: Record<string, string | number | null> = {};
    for (const col of input.report.columns) {
      const value = row[col.key];
      next[col.key] =
        value == null || typeof value === "string" || typeof value === "number"
          ? value ?? null
          : String(value);
    }
    return next;
  });

  const payload = {
    number,
    title: input.report.title,
    description: input.report.description,
    footnote: input.report.footnote,
    generatedAt: input.report.generatedAt,
    periodLabel: periodLabel(input.from, input.to),
    summary: input.report.summary.map((item) => ({
      label: item.label,
      value: item.value,
    })),
    columns: input.report.columns,
    rows,
    company,
  };

  const endpoint = `${workerBaseUrl()}/render-pdf`;
  const secret = process.env.WORKER_WAKE_SECRET?.trim();

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 90_000);

  try {
    const response = await fetch(endpoint, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        ...(secret ? { authorization: `Bearer ${secret}` } : {}),
      },
      body: JSON.stringify({ type: "admin_report", payload }),
      cache: "no-store",
      signal: controller.signal,
    });

    if (response.status === 503) {
      throw new WorkerUnavailableError("PDF worker is not ready");
    }

    if (!response.ok) {
      const text = await response.text().catch(() => "");
      throw new Error(
        `PDF worker returned HTTP ${response.status}${text ? `: ${text.slice(0, 200)}` : ""}`,
      );
    }

    const buffer = Buffer.from(await response.arrayBuffer());
    const filename =
      response.headers
        .get("content-disposition")
        ?.match(/filename="?([^"]+)"?/i)?.[1] ?? `${number}.pdf`;

    return { bytes: buffer, filename };
  } catch (error) {
    if (
      error instanceof Error &&
      (error.name === "AbortError" ||
        /fetch failed|ECONNREFUSED|ENOTFOUND/i.test(error.message))
    ) {
      throw new WorkerUnavailableError("PDF worker is unreachable", error);
    }
    throw error;
  } finally {
    clearTimeout(timer);
  }
}
