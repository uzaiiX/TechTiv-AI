import { prisma } from "@/lib/prisma";
import type {
  ReportDefinition,
  ReportFilters,
  ReportResult,
} from "@/lib/admin/reports/types";

/** Paying = ACTIVE (matches billing helpers). PAST_DUE shown separately. */
export async function runSubscribersReport(
  filters: ReportFilters,
): Promise<ReportResult> {
  const status =
    filters.status === "ACTIVE" ||
    filters.status === "PAST_DUE" ||
    filters.status === "CANCELED" ||
    filters.status === "INCOMPLETE"
      ? filters.status
      : undefined;

  const plan = filters.plan?.trim() || undefined;

  const subs = await prisma.subscription.findMany({
    where: {
      ...(status ? { status } : {}),
      ...(plan ? { plan } : {}),
    },
    orderBy: { updatedAt: "desc" },
    take: 2000,
    select: {
      id: true,
      email: true,
      plan: true,
      interval: true,
      status: true,
      creditsGranted: true,
      creditsRemaining: true,
      currentPeriodEnd: true,
      cancelAtPeriodEnd: true,
      createdAt: true,
    },
  });

  const active = subs.filter((s) => s.status === "ACTIVE");
  const pastDue = subs.filter((s) => s.status === "PAST_DUE");
  const canceled = subs.filter((s) => s.status === "CANCELED");
  const canceling = active.filter((s) => s.cancelAtPeriodEnd);

  const rows = subs.map((s) => ({
    email: s.email,
    plan: s.plan,
    interval: s.interval,
    status: s.status,
    canceling: s.cancelAtPeriodEnd ? "yes" : "",
    credits: `${s.creditsRemaining}/${s.creditsGranted}`,
    renews: s.currentPeriodEnd?.toISOString().slice(0, 10) ?? "",
    started: s.createdAt.toISOString().slice(0, 10),
    link: "/admin/payments",
  }));

  return {
    slug: "subscribers",
    title: "Subscribers",
    description: "Plan subscriptions by status, plan, and credits left.",
    footnote:
      "Active means status=ACTIVE (same rule as credit spend). Canceling = ACTIVE with cancelAtPeriodEnd.",
    columns: [
      { key: "email", label: "Email" },
      { key: "plan", label: "Plan" },
      { key: "interval", label: "Interval" },
      { key: "status", label: "Status" },
      { key: "canceling", label: "Canceling" },
      { key: "credits", label: "Credits left/granted" },
      { key: "renews", label: "Period end" },
      { key: "started", label: "Started" },
    ],
    summary: [
      { key: "active", label: "Active", value: active.length },
      { key: "canceling", label: "Canceling at period end", value: canceling.length },
      { key: "pastDue", label: "Past due", value: pastDue.length },
      { key: "canceled", label: "Canceled (in result)", value: canceled.length },
      { key: "rows", label: "Rows", value: rows.length },
    ],
    rows,
    generatedAt: new Date().toISOString(),
  };
}

export const subscribersReport: ReportDefinition = {
  slug: "subscribers",
  title: "Subscribers",
  description: "Plan subscriptions by status, plan, and credits left.",
  answers: "Who is on which plan, and who is canceling or past due?",
  run: runSubscribersReport,
};
