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

/**
 * Settled cash only: PAID $5 payments + ISSUED invoices with paidAt.
 * Never mixes outstanding / void / draft.
 */
export async function runRevenueReport(
  filters: ReportFilters,
): Promise<ReportResult> {
  const range = {
    from: filters.from ? startOfDay(filters.from) : defaultDateRange().from,
    to: filters.to ? endOfDay(filters.to) : defaultDateRange().to,
  };

  const currency = (filters.currency?.trim().toLowerCase() || "usd").slice(
    0,
    8,
  );

  const [payments, invoices] = await Promise.all([
    prisma.payment.findMany({
      where: {
        status: "PAID",
        currency,
        paidAt: { gte: range.from, lte: range.to },
      },
      orderBy: { paidAt: "desc" },
      take: 2000,
      select: {
        id: true,
        email: true,
        amountCents: true,
        currency: true,
        paidAt: true,
        analysisId: true,
      },
    }),
    prisma.billingDocument.findMany({
      where: {
        kind: "INVOICE",
        status: "ISSUED",
        currency,
        paidAt: { not: null, gte: range.from, lte: range.to },
        // Exclude $5 payment-linked invoices that would double-count Payment rows
        paymentId: null,
      },
      orderBy: { paidAt: "desc" },
      take: 2000,
      select: {
        id: true,
        number: true,
        email: true,
        amountCents: true,
        currency: true,
        paidAt: true,
        subscriptionId: true,
      },
    }),
  ]);

  // Also include payment-linked invoices as blueprint ($5) line items via Payment —
  // and plan invoices without paymentId as plan revenue.
  const blueprintCents = payments.reduce((sum, p) => sum + p.amountCents, 0);
  const planCents = invoices.reduce((sum, inv) => sum + inv.amountCents, 0);
  const refunded = await prisma.payment.aggregate({
    where: {
      status: "REFUNDED",
      currency,
      refundedAt: { gte: range.from, lte: range.to },
    },
    _sum: { amountCents: true },
  });
  const refundCents = refunded._sum.amountCents ?? 0;
  const netCents = blueprintCents + planCents - refundCents;

  const rows = [
    ...payments.map((p) => ({
      date: p.paidAt?.toISOString().slice(0, 10) ?? "",
      source: "$5 blueprint",
      reference: p.id,
      client: p.email,
      currency: p.currency.toUpperCase(),
      amount: centsToUsd(p.amountCents),
      link: p.analysisId ? `/admin/analyses/${p.analysisId}` : "/admin/payments",
    })),
    ...invoices.map((inv) => ({
      date: inv.paidAt?.toISOString().slice(0, 10) ?? "",
      source: "Plan invoice",
      reference: inv.number,
      client: inv.email,
      currency: inv.currency.toUpperCase(),
      amount: centsToUsd(inv.amountCents),
      link: "/admin/payments",
    })),
  ].sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));

  return {
    slug: "revenue",
    title: "Revenue",
    description: "Settled cash by period — $5 blueprints and plan invoices.",
    footnote:
      "Collected revenue only (PAID payments and ISSUED invoices with paidAt). Refunds are subtracted from the net. Currencies are not mixed.",
    columns: [
      { key: "date", label: "Date" },
      { key: "source", label: "Source" },
      { key: "reference", label: "Reference" },
      { key: "client", label: "Client" },
      { key: "currency", label: "Currency" },
      { key: "amount", label: "Amount" },
    ],
    summary: [
      { key: "blueprint", label: "$5 blueprints", value: formatUsd(blueprintCents) },
      { key: "plan", label: "Plan invoices", value: formatUsd(planCents) },
      { key: "refunds", label: "Refunds", value: formatUsd(refundCents) },
      { key: "net", label: "Net collected", value: formatUsd(netCents) },
      { key: "rows", label: "Rows", value: rows.length },
    ],
    rows,
    generatedAt: new Date().toISOString(),
  };
}

export const revenueReport: ReportDefinition = {
  slug: "revenue",
  title: "Revenue",
  description: "Settled cash by period — $5 blueprints and plan invoices.",
  answers: "How much collected cash landed this period, by source?",
  run: runRevenueReport,
};
