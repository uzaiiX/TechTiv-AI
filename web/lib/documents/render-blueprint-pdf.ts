import type { AnalysisDetail } from "@/lib/dashboard/types";
import type { ReportV2 } from "@/lib/report-v2/types";

export type BlueprintRenderPayload = {
  analysisId: string;
  domain: string;
  leadEmail?: string | null;
  generatedAt: string;
  appBaseUrl: string;
  report: ReportV2;
};

function workerBaseUrl(): string {
  const configured =
    process.env.WORKER_WAKE_URL?.trim() ||
    (process.env.NODE_ENV !== "production"
      ? "http://localhost:8080"
      : "");
  if (!configured) {
    throw new WorkerUnavailableError(
      "WORKER_WAKE_URL is not set — cannot render blueprint PDFs",
    );
  }
  return configured.replace(/\/wake\/?$/, "").replace(/\/$/, "");
}

function appBaseUrl(): string {
  return (
    process.env.NEXT_PUBLIC_APP_URL?.trim() ||
    process.env.BETTER_AUTH_URL?.trim() ||
    "http://localhost:3000"
  ).replace(/\/$/, "");
}

export function buildBlueprintPayload(
  detail: AnalysisDetail,
): BlueprintRenderPayload {
  const report = detail.proposal?.reportJson;
  if (!report) {
    throw new Error("Proposal report is missing");
  }

  return {
    analysisId: detail.id,
    domain: detail.domain,
    leadEmail: detail.leadEmail,
    generatedAt: detail.completedAt ?? detail.createdAt ?? new Date().toISOString(),
    appBaseUrl: appBaseUrl(),
    report,
  };
}

export async function renderBlueprintPdfViaWorker(
  detail: AnalysisDetail,
): Promise<{ bytes: Uint8Array; filename: string }> {
  const payload = buildBlueprintPayload(detail);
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
      body: JSON.stringify({ type: "blueprint", payload }),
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
        ?.match(/filename="?([^"]+)"?/i)?.[1] ??
      `techtivai-${detail.domain.replace(/[^a-z0-9.-]/gi, "_")}.pdf`;

    return { bytes: buffer, filename };
  } catch (error) {
    if (
      error instanceof Error &&
      (error.name === "AbortError" ||
        /fetch failed|ECONNREFUSED|ENOTFOUND/i.test(error.message))
    ) {
      throw new WorkerUnavailableError(
        "PDF worker is unreachable",
        error,
      );
    }
    throw error;
  } finally {
    clearTimeout(timer);
  }
}

export class WorkerUnavailableError extends Error {
  constructor(message: string, cause?: unknown) {
    super(message);
    this.name = "WorkerUnavailableError";
    if (cause !== undefined) {
      (this as Error & { cause?: unknown }).cause = cause;
    }
  }
}
