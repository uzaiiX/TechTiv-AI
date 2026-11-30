import { prisma } from "@/lib/prisma";
import {
  centsToUsd,
  defaultDateRange,
  endOfDay,
  formatUsd,
  startOfDay,
  type ReportDefinition,
  type ReportFilters,
  type ReportResult,
} from "@/lib/admin/reports/types";

export async function runInvoicesReport(
  filters: ReportFilters,
): Promise<ReportResult> {
  const range = {
    from: filters.from ? startOfDay(filters.from) : defaultDateRange().from,
    to: filters.to ? endOfDay(filters.to) : defaultDateRange().to,
  };

  const status =
    filters.status === "ISSUED" || filters.status === "VOID"
      ? filters.status
      : undefined;

  const docs = await prisma.billingDocument.findMany({
    where: {
      kind: "INVOICE",
      issuedAt: { gte: range.from, lte: range.to },
      ...(status ? { status } : {}),
    },
    orderBy: { issuedAt: "desc" },
    take: 2000,
    select: {
      id: true,
      number: true,
      status: true,
      email: true,
      amountCents: true,
      taxCents: true,
      subtotalCents: true,
      currency: true,
      issuedAt: true,
      paidAt: true,
      paymentId: true,
      subscriptionId: true,
      stripeInvoiceId: true,
    },
  });

  const issued = docs.filter((d) => d.status === "ISSUED");
  const voided = docs.filter((d) => d.status === "VOID");
  const paid = issued.filter((d) => d.paidAt);
  const unpaid = issued.filter((d) => !d.paidAt);
  const totalCents = issued.reduce((sum, d) => sum + d.amountCents, 0);
  const paidCents = paid.reduce((sum, d) => sum + d.amountCents, 0);

  const rows = docs.map((d) => ({
    number: d.number,
    status: d.status,
    client: d.email,
    issued: d.issuedAt.toISOString().slice(0, 10),
    paid: d.paidAt?.toISOString().slice(0, 10) ?? "",
    currency: d.currency.toUpperCase(),
    subtotal: centsToUsd(d.subtotalCents),
    tax: centsToUsd(d.taxCents),
    amount: centsToUsd(d.amountCents),
    stripe: d.stripeInvoiceId ?? "",
    link: "/admin/payments",
  }));

  return {
    slug: "invoices",
    title: "Invoice register",
    description: "All branded invoices issued in the period.",
    footnote:
      "Includes ISSUED and VOID. Outstanding = ISSUED without paidAt.",
    columns: [
      { key: "number", label: "Number" },
      { key: "status", label: "Status" },
      { key: "client", label: "Client" },
      { key: "issued", label: "Issued" },
      { key: "paid", label: "Paid" },
      { key: "currency", label: "Currency" },
      { key: "amount", label: "Amount" },
      { key: "stripe", label: "Stripe invoice" },
    ],
    summary: [
      { key: "issued", label: "Issued", value: issued.length },
      { key: "paid", label: "Paid", value: paid.length },
      { key: "outstanding", label: "Outstanding", value: unpaid.length },
      { key: "void", label: "Void", value: voided.length },
      { key: "total", label: "Issued total", value: formatUsd(totalCents) },
      { key: "collected", label: "Collected", value: formatUsd(paidCents) },
    ],
    rows,
    generatedAt: new Date().toISOString(),
  };
}

export const invoicesReport: ReportDefinition = {
  slug: "invoices",
  title: "Invoice register",
  description: "All branded invoices issued in the period.",
  answers: "Which invoices were issued, paid, or still outstanding?",
  run: runInvoicesReport,
};
