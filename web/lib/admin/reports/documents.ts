import { prisma } from "@/lib/prisma";
import {
  defaultDateRange,
  endOfDay,
  startOfDay,
  type ReportDefinition,
  type ReportFilters,
  type ReportResult,
} from "@/lib/admin/reports/types";

export async function runDocumentsReport(
  filters: ReportFilters,
): Promise<ReportResult> {
  const range = {
    from: filters.from ? startOfDay(filters.from) : defaultDateRange().from,
    to: filters.to ? endOfDay(filters.to) : defaultDateRange().to,
  };

  const kindFilter = filters.kind?.trim().toUpperCase() || null;
  const statusFilter = filters.status?.trim().toUpperCase() || null;

  const [agreements, fsds] = await Promise.all([
    kindFilter === "FSD"
      ? Promise.resolve([])
      : prisma.agreementDocument.findMany({
          where: {
            issuedAt: { gte: range.from, lte: range.to },
            ...(kindFilter === "NDA" || kindFilter === "AGREEMENT"
              ? { kind: kindFilter }
              : {}),
            ...(statusFilter ? { status: statusFilter as never } : {}),
          },
          orderBy: { issuedAt: "desc" },
          take: 1000,
          select: {
            id: true,
            number: true,
            kind: true,
            status: true,
            partyName: true,
            partyEmail: true,
            issuedAt: true,
            sentAt: true,
            signedPdfKey: true,
          },
        }),
    kindFilter === "NDA" || kindFilter === "AGREEMENT"
      ? Promise.resolve([])
      : prisma.fsdDocument.findMany({
          where: {
            issuedAt: { gte: range.from, lte: range.to },
            ...(statusFilter ? { status: statusFilter as never } : {}),
          },
          orderBy: { issuedAt: "desc" },
          take: 1000,
          select: {
            id: true,
            number: true,
            status: true,
            partyName: true,
            partyEmail: true,
            issuedAt: true,
            sentAt: true,
            signedPdfKey: true,
          },
        }),
  ]);

  const rows = [
    ...agreements.map((d) => ({
      type: d.kind,
      number: d.number,
      status: d.status,
      client: `${d.partyName} <${d.partyEmail}>`,
      issued: d.issuedAt.toISOString().slice(0, 10),
      sent: d.sentAt?.toISOString().slice(0, 10) ?? "",
      signed: d.signedPdfKey ? "yes" : "",
      link: `/admin/agreements/${d.id}`,
    })),
    ...fsds.map((d) => ({
      type: "FSD",
      number: d.number,
      status: d.status,
      client: `${d.partyName} <${d.partyEmail}>`,
      issued: d.issuedAt.toISOString().slice(0, 10),
      sent: d.sentAt?.toISOString().slice(0, 10) ?? "",
      signed: d.signedPdfKey ? "yes" : "",
      link: `/admin/fsds/${d.id}`,
    })),
  ].sort((a, b) => (a.issued < b.issued ? 1 : a.issued > b.issued ? -1 : 0));

  const countStatus = (status: string) =>
    rows.filter((r) => r.status === status).length;

  return {
    slug: "documents",
    title: "Documents",
    description: "NDAs, agreements, and FSDs by type and status.",
    footnote:
      "Waiting for signature ≈ SENT without a signed PDF on file.",
    columns: [
      { key: "type", label: "Type" },
      { key: "number", label: "Number" },
      { key: "status", label: "Status" },
      { key: "client", label: "Client" },
      { key: "issued", label: "Issued" },
      { key: "sent", label: "Sent" },
      { key: "signed", label: "Signed filed" },
    ],
    summary: [
      { key: "total", label: "Total", value: rows.length },
      { key: "draft", label: "Draft", value: countStatus("DRAFT") },
      { key: "approved", label: "Approved", value: countStatus("APPROVED") },
      { key: "sent", label: "Sent", value: countStatus("SENT") },
      {
        key: "waiting",
        label: "Waiting for signature",
        value: rows.filter((r) => r.status === "SENT" && !r.signed).length,
      },
      {
        key: "signed",
        label: "Signed received",
        value: countStatus("SIGNED_RECEIVED"),
      },
    ],
    rows,
    generatedAt: new Date().toISOString(),
  };
}

export const documentsReport: ReportDefinition = {
  slug: "documents",
  title: "Documents",
  description: "NDAs, agreements, and FSDs by type and status.",
  answers: "How many legal docs are draft, sent, or signed?",
  run: runDocumentsReport,
};
