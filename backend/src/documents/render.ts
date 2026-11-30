import { buildAdminReportHtml } from "./admin-report-html.js";
import { buildAgreementHtml } from "./agreement-html.js";
import { buildBlueprintHtml } from "./blueprint-html.js";
import { buildFsdHtml } from "./fsd-html.js";
import { buildInvoiceHtml } from "./invoice-html.js";
import { buildNdaHtml } from "./nda-html.js";
import { buildPackageHtml } from "./package-html.js";
import { getBrowser, withRenderLock } from "./browser.js";
import {
  renderRequestSchema,
  type AdminReportPayload,
  type BlueprintPayload,
  type FsdPayload,
  type InvoicePayload,
  type NdaPayload,
  type RenderRequest,
  type ServicesAgreementPayload,
  type SubscriberPackagePayload,
} from "./types.js";

async function htmlToPdf(html: string): Promise<Buffer> {
  const browser = await getBrowser();
  const page = await browser.newPage();
  try {
    await page.setContent(html, { waitUntil: "networkidle", timeout: 60_000 });
    const pdf = await page.pdf({
      format: "A4",
      preferCSSPageSize: true,
      printBackground: true,
      displayHeaderFooter: false,
      margin: { top: "0", bottom: "0", left: "0", right: "0" },
    });
    return Buffer.from(pdf);
  } finally {
    await page.close();
  }
}

async function renderBlueprintPdf(payload: BlueprintPayload): Promise<Buffer> {
  return htmlToPdf(buildBlueprintHtml(payload));
}

async function renderInvoicePdf(payload: InvoicePayload): Promise<Buffer> {
  return htmlToPdf(buildInvoiceHtml(payload));
}

async function renderPackagePdf(
  payload: SubscriberPackagePayload,
): Promise<Buffer> {
  return htmlToPdf(buildPackageHtml(payload));
}

async function renderNdaPdf(payload: NdaPayload): Promise<Buffer> {
  return htmlToPdf(buildNdaHtml(payload));
}

async function renderAgreementPdf(
  payload: ServicesAgreementPayload,
): Promise<Buffer> {
  return htmlToPdf(buildAgreementHtml(payload));
}

async function renderFsdPdf(payload: FsdPayload): Promise<Buffer> {
  return htmlToPdf(buildFsdHtml(payload));
}

async function renderAdminReportPdf(
  payload: AdminReportPayload,
): Promise<Buffer> {
  return htmlToPdf(buildAdminReportHtml(payload));
}

export async function renderDocumentPdf(
  raw: unknown,
): Promise<{ bytes: Buffer; filename: string }> {
  const request: RenderRequest = renderRequestSchema.parse(raw);

  const bytes = await withRenderLock(async () => {
    if (request.type === "blueprint") {
      return renderBlueprintPdf(request.payload);
    }
    if (request.type === "invoice") {
      return renderInvoicePdf(request.payload);
    }
    if (request.type === "subscriber_package") {
      return renderPackagePdf(request.payload);
    }
    if (request.type === "nda") {
      return renderNdaPdf(request.payload);
    }
    if (request.type === "agreement") {
      return renderAgreementPdf(request.payload);
    }
    if (request.type === "fsd") {
      return renderFsdPdf(request.payload);
    }
    if (request.type === "admin_report") {
      return renderAdminReportPdf(request.payload);
    }
    throw new Error(
      `Unsupported document type: ${(request as { type: string }).type}`,
    );
  });

  if (request.type === "blueprint") {
    const domainSafe = request.payload.domain.replace(/[^a-z0-9.-]/gi, "_");
    return { bytes, filename: `techtivai-${domainSafe}.pdf` };
  }

  return {
    bytes,
    filename: `${request.payload.number}.pdf`,
  };
}
