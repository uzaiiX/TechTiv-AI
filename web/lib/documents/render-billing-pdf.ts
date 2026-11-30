import type { BillingDocument } from "@/lib/generated/prisma/client";
import {
  billingDocumentToInvoicePayload,
  billingDocumentToPackagePayload,
} from "@/lib/billing/billing-documents";
import { WorkerUnavailableError } from "@/lib/documents/render-blueprint-pdf";

function workerBaseUrl(): string {
  const configured =
    process.env.WORKER_WAKE_URL?.trim() ||
    (process.env.NODE_ENV !== "production"
      ? "http://localhost:8080"
      : "");
  if (!configured) {
    throw new WorkerUnavailableError(
      "WORKER_WAKE_URL is not set — cannot render billing PDFs",
    );
  }
  return configured.replace(/\/wake\/?$/, "").replace(/\/$/, "");
}

export async function renderBillingDocumentPdfViaWorker(
  doc: BillingDocument,
): Promise<{ bytes: Uint8Array; filename: string }> {
  const type =
    doc.kind === "PACKAGE" ? "subscriber_package" : "invoice";
  const payload =
    doc.kind === "PACKAGE"
      ? billingDocumentToPackagePayload(doc)
      : billingDocumentToInvoicePayload(doc);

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
      body: JSON.stringify({ type, payload }),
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
        ?.match(/filename="?([^"]+)"?/i)?.[1] ?? `${doc.number}.pdf`;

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
