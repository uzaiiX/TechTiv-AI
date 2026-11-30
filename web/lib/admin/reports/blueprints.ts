import { prisma } from "@/lib/prisma";
import {
  defaultDateRange,
  endOfDay,
  formatUsd,
  startOfDay,
  type ReportDefinition,
  type ReportFilters,
  type ReportResult,
} from "@/lib/admin/reports/types";

export async function runBlueprintsReport(
  filters: ReportFilters,
): Promise<ReportResult> {
  const range = {
    from: filters.from ? startOfDay(filters.from) : defaultDateRange().from,
    to: filters.to ? endOfDay(filters.to) : defaultDateRange().to,
  };

  const status = filters.status?.trim() || undefined;

  const [analyses, payments, failures] = await Promise.all([
    prisma.analysis.findMany({
      where: {
        createdAt: { gte: range.from, lte: range.to },
        ...(status ? { status: status as never } : {}),
      },
      orderBy: { createdAt: "desc" },
      take: 2000,
      select: {
        id: true,
        domain: true,
        status: true,
        createdAt: true,
        completedAt: true,
        errorMsg: true,
        lead: { select: { email: true, name: true } },
      },
    }),
    prisma.payment.findMany({
      where: {
        status: "PAID",
        paidAt: { gte: range.from, lte: range.to },
      },
      select: { amountCents: true, analysisId: true },
    }),
    prisma.toolUsageLog.groupBy({
      by: ["provider"],
      where: {
        status: "failed",
        createdAt: { gte: range.from, lte: range.to },
      },
      _count: { provider: true },
    }),
  ]);

  const byStatus = new Map<string, number>();
  let durationSum = 0;
  let durationCount = 0;
  for (const a of analyses) {
    byStatus.set(a.status, (byStatus.get(a.status) ?? 0) + 1);
    if (a.completedAt) {
      const mins =
        (a.completedAt.getTime() - a.createdAt.getTime()) / 60_000;
      if (mins > 0) {
        durationSum += mins;
        durationCount += 1;
      }
    }
  }

  const unlockCents = payments.reduce((sum, p) => sum + p.amountCents, 0);
  const avgMinutes =
    durationCount > 0 ? Math.round(durationSum / durationCount) : null;
  const failed = byStatus.get("FAILED") ?? 0;
  const done = byStatus.get("DONE") ?? 0;

  const rows = analyses.map((a) => {
    const mins =
      a.completedAt != null
        ? Math.round(
            (a.completedAt.getTime() - a.createdAt.getTime()) / 60_000,
          )
        : null;
    return {
      domain: a.domain,
      status: a.status,
      client: a.lead?.email ?? "",
      created: a.createdAt.toISOString().slice(0, 10),
      completed: a.completedAt?.toISOString().slice(0, 10) ?? "",
      minutes: mins ?? "",
      error: a.errorMsg?.slice(0, 120) ?? "",
      link: `/admin/analyses/${a.id}`,
    };
  });

  return {
    slug: "blueprints",
    title: "Blueprints",
    description: "Analysis runs by status, duration, failures, and unlocks.",
    footnote:
      "Provider failure counts are tool_usage_log rows with status=failed in the same period.",
    columns: [
      { key: "domain", label: "Domain" },
      { key: "status", label: "Status" },
      { key: "client", label: "Client" },
      { key: "created", label: "Created" },
      { key: "completed", label: "Completed" },
      { key: "minutes", label: "Minutes" },
      { key: "error", label: "Error" },
    ],
    summary: [
      { key: "runs", label: "Runs", value: analyses.length },
      { key: "done", label: "Done", value: done },
      { key: "failed", label: "Failed", value: failed },
      {
        key: "avg",
        label: "Avg minutes (done)",
        value: avgMinutes ?? "—",
      },
      {
        key: "unlocks",
        label: "$5 unlocks",
        value: `${payments.length} (${formatUsd(unlockCents)})`,
      },
      {
        key: "providerFails",
        label: "Provider failures",
        value: failures.reduce((s, f) => s + (f._count?.provider ?? 0), 0),
      },
    ],
    rows,
    generatedAt: new Date().toISOString(),
  };
}

export const blueprintsReport: ReportDefinition = {
  slug: "blueprints",
  title: "Blueprints",
  description: "Analysis runs by status, duration, failures, and unlocks.",
  answers: "How many blueprints ran, finished, or failed — and at what cost?",
  run: runBlueprintsReport,
};
