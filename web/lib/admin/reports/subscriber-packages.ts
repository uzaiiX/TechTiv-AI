import { prisma } from "@/lib/prisma";
import {
  centsToUsd,
  defaultDateRange,
  endOfDay,
  formatUsd,
  monthKey,
  startOfDay,
  type ReportDefinition,
  type ReportFilters,
  type ReportResult,
} from "@/lib/admin/reports/types";

export async function runSubscriberPackagesReport(
  filters: ReportFilters,
): Promise<ReportResult> {
  const range = {
    from: filters.from ? startOfDay(filters.from) : defaultDateRange().from,
    to: filters.to ? endOfDay(filters.to) : defaultDateRange().to,
  };

  const docs = await prisma.billingDocument.findMany({
    where: {
      kind: "PACKAGE",
      issuedAt: { gte: range.from, lte: range.to },
      status: "ISSUED",
    },
    orderBy: { issuedAt: "desc" },
    take: 2000,
    select: {
      id: true,
      number: true,
      email: true,
      amountCents: true,
      currency: true,
      issuedAt: true,
      periodStart: true,
      periodEnd: true,
      subscriptionId: true,
      meta: true,
      subscription: {
        select: { plan: true, interval: true, status: true },
      },
    },
  });

  const byPlanMonth = new Map<
    string,
    { plan: string; month: string; count: number; amountCents: number }
  >();

  for (const doc of docs) {
    const meta =
      doc.meta && typeof doc.meta === "object" && !Array.isArray(doc.meta)
        ? (doc.meta as Record<string, unknown>)
        : {};
    const plan =
      doc.subscription?.plan ||
      (typeof meta.plan === "string" ? meta.plan : "unknown");
    const month = monthKey(doc.issuedAt);
    const key = `${plan}|${month}`;
    const existing = byPlanMonth.get(key) ?? {
      plan,
      month,
      count: 0,
      amountCents: 0,
    };
    existing.count += 1;
    existing.amountCents += doc.amountCents;
    byPlanMonth.set(key, existing);
  }

  const rollupRows = Array.from(byPlanMonth.values())
    .sort((a, b) =>
      a.month === b.month
        ? a.plan.localeCompare(b.plan)
        : a.month < b.month
          ? 1
          : -1,
    )
    .map((row) => ({
      month: row.month,
      plan: row.plan,
      packages: row.count,
      amount: centsToUsd(row.amountCents),
    }));

  const detailRows = docs.map((doc) => {
    const meta =
      doc.meta && typeof doc.meta === "object" && !Array.isArray(doc.meta)
        ? (doc.meta as Record<string, unknown>)
        : {};
    const plan =
      doc.subscription?.plan ||
      (typeof meta.plan === "string" ? meta.plan : "unknown");
    return {
      number: doc.number,
      client: doc.email,
      plan,
      interval: doc.subscription?.interval ?? "",
      subStatus: doc.subscription?.status ?? "",
      issued: doc.issuedAt.toISOString().slice(0, 10),
      period: [
        doc.periodStart?.toISOString().slice(0, 10) ?? "",
        doc.periodEnd?.toISOString().slice(0, 10) ?? "",
      ]
        .filter(Boolean)
        .join(" → "),
      amount: centsToUsd(doc.amountCents),
      link: "/admin/payments",
    };
  });

  const totalCents = docs.reduce((sum, d) => sum + d.amountCents, 0);
  const activeSubs = await prisma.subscription.count({
    where: { status: "ACTIVE" },
  });
  const canceledInPeriod = await prisma.subscription.count({
    where: {
      status: "CANCELED",
      updatedAt: { gte: range.from, lte: range.to },
    },
  });

  return {
    slug: "subscriber-packages",
    title: "Subscriber packages",
    description: "Package confirmation PDFs by plan and month.",
    footnote:
      "Rollup counts PACKAGE billing documents issued in the range. Active subscribers is a live snapshot.",
    columns: [
      { key: "number", label: "Number" },
      { key: "client", label: "Client" },
      { key: "plan", label: "Plan" },
      { key: "interval", label: "Interval" },
      { key: "subStatus", label: "Sub status" },
      { key: "issued", label: "Issued" },
      { key: "period", label: "Period" },
      { key: "amount", label: "Amount" },
    ],
    summary: [
      { key: "packages", label: "Packages issued", value: docs.length },
      { key: "amount", label: "Package total", value: formatUsd(totalCents) },
      { key: "active", label: "Active subscribers (now)", value: activeSubs },
      {
        key: "canceled",
        label: "Canceled in period",
        value: canceledInPeriod,
      },
      {
        key: "rollup",
        label: "Plan×month groups",
        value: rollupRows.length,
      },
    ],
    // Detail rows for export; rollup is in summary. Put rollup as leading
    // synthetic rows would confuse — keep detail as primary table.
    rows: detailRows,
    generatedAt: new Date().toISOString(),
  };
}

export const subscriberPackagesReport: ReportDefinition = {
  slug: "subscriber-packages",
  title: "Subscriber packages",
  description: "Package confirmation PDFs by plan and month.",
  answers: "How many package confirmations per plan this month?",
  run: runSubscriberPackagesReport,
};
