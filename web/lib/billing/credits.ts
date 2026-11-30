import { prisma } from "@/lib/prisma";
import { getPlan } from "@/lib/billing/plans";
import { nextRefillAt, planChangeBalance } from "@/lib/billing/credit-math";

/**
 * Plan credits. `Subscription.creditsRemaining` is the live balance and every change
 * also writes one CreditLedger row, so the balance can always be explained.
 */

function isUniqueViolation(error: unknown): boolean {
  return (
    Boolean(error) &&
    typeof error === "object" &&
    "code" in (error as Record<string, unknown>) &&
    String((error as { code: unknown }).code) === "P2002"
  );
}

/** Yearly plans refill every month. Runs before a balance is read or spent. */
export async function refillYearlyCreditsIfDue(
  subscriptionId: string,
  now = new Date(),
): Promise<void> {
  const sub = await prisma.subscription.findUnique({
    where: { id: subscriptionId },
    select: {
      id: true,
      email: true,
      plan: true,
      interval: true,
      status: true,
      currentPeriodStart: true,
      currentPeriodEnd: true,
      creditsResetAt: true,
      creditsRemaining: true,
    },
  });
  if (
    !sub ||
    sub.interval !== "YEAR" ||
    sub.status !== "ACTIVE" ||
    !sub.creditsResetAt ||
    sub.creditsResetAt.getTime() > now.getTime() ||
    !sub.currentPeriodStart
  ) {
    return;
  }
  const plan = getPlan(sub.plan);
  if (!plan) return;

  const next = nextRefillAt(sub.currentPeriodStart, now, sub.currentPeriodEnd);

  await prisma.$transaction(async (tx) => {
    // Only one request may claim this refill.
    const claimed = await tx.subscription.updateMany({
      where: { id: sub.id, creditsResetAt: sub.creditsResetAt },
      data: {
        creditsResetAt: next,
        creditsGranted: plan.creditsPerPeriod,
        creditsRemaining: plan.creditsPerPeriod,
      },
    });
    if (claimed.count !== 1) return;

    if (sub.creditsRemaining > 0) {
      await tx.creditLedger.create({
        data: {
          subscriptionId: sub.id,
          email: sub.email,
          delta: -sub.creditsRemaining,
          balanceAfter: 0,
          reason: "EXPIRED",
          note: "Unused credits from last month",
        },
      });
    }
    await tx.creditLedger.create({
      data: {
        subscriptionId: sub.id,
        email: sub.email,
        delta: plan.creditsPerPeriod,
        balanceAfter: plan.creditsPerPeriod,
        reason: "PLAN_GRANT",
        note: "Monthly refill on a yearly plan",
      },
    });
  });
}

/** The active plan for an email, if it still has a credit to spend. */
export async function findSpendableSubscription(
  email: string,
): Promise<{ id: string } | null> {
  const normalized = email.trim().toLowerCase();
  if (!normalized) return null;

  const sub = await prisma.subscription.findFirst({
    where: { email: normalized, status: "ACTIVE" },
    orderBy: { createdAt: "desc" },
    select: { id: true, interval: true },
  });
  if (!sub) return null;

  if (sub.interval === "YEAR") await refillYearlyCreditsIfDue(sub.id);

  const fresh = await prisma.subscription.findUnique({
    where: { id: sub.id },
    select: { id: true, status: true, creditsRemaining: true },
  });
  if (!fresh || fresh.status !== "ACTIVE" || fresh.creditsRemaining < 1) return null;
  return { id: fresh.id };
}

/** Spend one plan credit. Returns false if another request already took the last one. */
export async function spendPlanCredit(
  subscriptionId: string,
  analysisId: string,
): Promise<boolean> {
  return prisma.$transaction(async (tx) => {
    const taken = await tx.subscription.updateMany({
      where: { id: subscriptionId, status: "ACTIVE", creditsRemaining: { gt: 0 } },
      data: { creditsRemaining: { decrement: 1 } },
    });
    if (taken.count !== 1) return false;

    const row = await tx.subscription.findUnique({
      where: { id: subscriptionId },
      select: { email: true, creditsRemaining: true },
    });
    await tx.creditLedger.create({
      data: {
        subscriptionId,
        email: row?.email ?? "",
        delta: -1,
        balanceAfter: row?.creditsRemaining ?? 0,
        reason: "ANALYSIS_USED",
        analysisId,
      },
    });
    return true;
  });
}

/** Give the credit back when the run could not start. Only undoes a spend that is still open. */
export async function refundPlanCredit(analysisId: string): Promise<void> {
  await prisma.$transaction(async (tx) => {
    const last = await tx.creditLedger.findFirst({
      where: {
        analysisId,
        reason: { in: ["ANALYSIS_USED", "ANALYSIS_REFUND"] },
      },
      orderBy: { createdAt: "desc" },
      select: { subscriptionId: true, reason: true, email: true },
    });
    if (!last || last.reason !== "ANALYSIS_USED") return;

    const sub = await tx.subscription.update({
      where: { id: last.subscriptionId },
      data: { creditsRemaining: { increment: 1 } },
      select: { creditsRemaining: true },
    });
    await tx.creditLedger.create({
      data: {
        subscriptionId: last.subscriptionId,
        email: last.email,
        delta: 1,
        balanceAfter: sub.creditsRemaining,
        reason: "ANALYSIS_REFUND",
        analysisId,
        note: "Research could not start",
      },
    });
  });
}

/** New billing period paid: unused credits expire and the plan amount is granted. Safe to repeat. */
export async function grantPeriodCredits(input: {
  subscriptionId: string;
  invoiceId: string;
  /** Yearly plans: when the first monthly refill is due. */
  nextRefill: Date | null;
}): Promise<boolean> {
  try {
    return await prisma.$transaction(async (tx) => {
      const sub = await tx.subscription.findUnique({
        where: { id: input.subscriptionId },
        select: { id: true, email: true, plan: true, creditsRemaining: true },
      });
      const plan = getPlan(sub?.plan);
      if (!sub || !plan) return false;

      const already = await tx.creditLedger.findFirst({
        where: { stripeInvoiceId: input.invoiceId, reason: "PLAN_GRANT" },
        select: { id: true },
      });
      if (already) return false;

      if (sub.creditsRemaining > 0) {
        await tx.creditLedger.create({
          data: {
            subscriptionId: sub.id,
            email: sub.email,
            delta: -sub.creditsRemaining,
            balanceAfter: 0,
            reason: "EXPIRED",
            stripeInvoiceId: input.invoiceId,
            note: "Unused credits from the last period",
          },
        });
      }
      await tx.subscription.update({
        where: { id: sub.id },
        data: {
          creditsGranted: plan.creditsPerPeriod,
          creditsRemaining: plan.creditsPerPeriod,
          creditsResetAt: input.nextRefill,
        },
      });
      await tx.creditLedger.create({
        data: {
          subscriptionId: sub.id,
          email: sub.email,
          delta: plan.creditsPerPeriod,
          balanceAfter: plan.creditsPerPeriod,
          reason: "PLAN_GRANT",
          stripeInvoiceId: input.invoiceId,
        },
      });
      return true;
    });
  } catch (error) {
    if (isUniqueViolation(error)) return false;
    throw error;
  }
}

/** The customer moved to another plan. Keep what they already spent this period. */
export async function applyPlanChange(
  subscriptionId: string,
  newPlanKey: string,
): Promise<void> {
  const newPlan = getPlan(newPlanKey);
  if (!newPlan) return;

  await prisma.$transaction(async (tx) => {
    const sub = await tx.subscription.findUnique({
      where: { id: subscriptionId },
      select: {
        id: true,
        email: true,
        plan: true,
        creditsGranted: true,
        creditsRemaining: true,
      },
    });
    if (!sub || sub.plan === newPlan.key) return;

    const next = planChangeBalance({
      oldGranted: sub.creditsGranted,
      newCredits: newPlan.creditsPerPeriod,
      remaining: sub.creditsRemaining,
    });
    await tx.subscription.update({
      where: { id: sub.id },
      data: {
        plan: newPlan.key,
        creditsGranted: next.granted,
        creditsRemaining: next.remaining,
      },
    });
    await tx.creditLedger.create({
      data: {
        subscriptionId: sub.id,
        email: sub.email,
        delta: next.remaining - sub.creditsRemaining,
        balanceAfter: next.remaining,
        reason: "PLAN_CHANGE",
        note: `Moved from ${sub.plan} to ${newPlan.key}`,
      },
    });
  });
}

/** Subscription ended: unused credits are gone. */
export async function expireAllCredits(
  subscriptionId: string,
  note: string,
): Promise<void> {
  await prisma.$transaction(async (tx) => {
    const sub = await tx.subscription.findUnique({
      where: { id: subscriptionId },
      select: { id: true, email: true, creditsRemaining: true },
    });
    if (!sub) return;
    await tx.subscription.update({
      where: { id: sub.id },
      data: { creditsRemaining: 0, creditsResetAt: null },
    });
    if (sub.creditsRemaining > 0) {
      await tx.creditLedger.create({
        data: {
          subscriptionId: sub.id,
          email: sub.email,
          delta: -sub.creditsRemaining,
          balanceAfter: 0,
          reason: "EXPIRED",
          note,
        },
      });
    }
  });
}
