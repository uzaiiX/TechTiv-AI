import { prisma } from "@/lib/prisma";
import {
  defaultDateRange,
  endOfDay,
  startOfDay,
  type ReportDefinition,
  type ReportFilters,
  type ReportResult,
} from "@/lib/admin/reports/types";

export async function runCreditsReport(
  filters: ReportFilters,
): Promise<ReportResult> {
  const range = {
    from: filters.from ? startOfDay(filters.from) : defaultDateRange().from,
    to: filters.to ? endOfDay(filters.to) : defaultDateRange().to,
  };

  const entries = await prisma.creditLedger.findMany({
    where: {
      createdAt: { gte: range.from, lte: range.to },
    },
    orderBy: { createdAt: "desc" },
    take: 3000,
    select: {
      id: true,
      email: true,
      delta: true,
      balanceAfter: true,
      reason: true,
      analysisId: true,
      note: true,
      createdAt: true,
      subscription: { select: { plan: true, status: true } },
    },
  });

  const sumBy = (reason: string) =>
    entries
      .filter((e) => e.reason === reason)
      .reduce((sum, e) => sum + e.delta, 0);

  const granted =
    sumBy("PLAN_GRANT") + sumBy("PLAN_CHANGE") + sumBy("ADMIN_ADJUST");
  const used = Math.abs(
    entries
      .filter((e) => e.reason === "ANALYSIS_USED")
      .reduce((sum, e) => sum + e.delta, 0),
  );
  const expired = Math.abs(sumBy("EXPIRED"));
  const refunded = sumBy("ANALYSIS_REFUND");

  const rows = entries.map((e) => ({
    date: e.createdAt.toISOString().slice(0, 19).replace("T", " "),
    email: e.email,
    plan: e.subscription?.plan ?? "",
    reason: e.reason,
    delta: e.delta,
    balanceAfter: e.balanceAfter,
    analysis: e.analysisId ?? "",
    note: e.note ?? "",
    link: e.analysisId
      ? `/admin/analyses/${e.analysisId}`
      : "/admin/payments",
  }));

  return {
    slug: "credits",
    title: "Credits",
    description: "Credit ledger: granted, used, expired, and adjusted.",
    footnote:
      "Delta is signed (negative = spent/expired). Totals below use absolute values for used/expired.",
    columns: [
      { key: "date", label: "When" },
      { key: "email", label: "Email" },
      { key: "plan", label: "Plan" },
      { key: "reason", label: "Reason" },
      { key: "delta", label: "Delta" },
      { key: "balanceAfter", label: "Balance after" },
      { key: "analysis", label: "Analysis" },
      { key: "note", label: "Note" },
    ],
    summary: [
      { key: "granted", label: "Net grants/adjustments", value: granted },
      { key: "used", label: "Used on analyses", value: used },
      { key: "expired", label: "Expired", value: expired },
      { key: "refunded", label: "Analysis refunds", value: refunded },
      { key: "rows", label: "Ledger rows", value: rows.length },
    ],
    rows,
    generatedAt: new Date().toISOString(),
  };
}

export const creditsReport: ReportDefinition = {
  slug: "credits",
  title: "Credits",
  description: "Credit ledger: granted, used, expired, and adjusted.",
  answers: "How many credits were granted, used, or expired?",
  run: runCreditsReport,
};
