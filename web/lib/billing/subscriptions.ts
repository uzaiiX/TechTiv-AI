import type Stripe from "stripe";
import {
  issueSubscriberPackage,
  issueSubscriptionInvoice,
} from "@/lib/billing/billing-documents";
import {
  applyPlanChange,
  expireAllCredits,
  grantPeriodCredits,
} from "@/lib/billing/credits";
import { nextRefillAt } from "@/lib/billing/credit-math";
import {
  isPlanInterval,
  isPlanKey,
  parsePlanLookupKey,
  type PlanInterval,
  type PlanKey,
} from "@/lib/billing/plans";
import { prisma } from "@/lib/prisma";

type SubscriptionStatus = "ACTIVE" | "PAST_DUE" | "CANCELED" | "INCOMPLETE";

export function mapStripeStatus(status: Stripe.Subscription.Status): SubscriptionStatus {
  switch (status) {
    case "active":
    case "trialing":
      return "ACTIVE";
    case "past_due":
    case "unpaid":
    case "paused":
      return "PAST_DUE";
    case "canceled":
    case "incomplete_expired":
      return "CANCELED";
    default:
      return "INCOMPLETE";
  }
}

/** Which of our plans this Stripe subscription is on. Metadata first, then the lookup key. */
export function planFromStripePrice(
  price: Stripe.Price | undefined,
): { plan: PlanKey; interval: PlanInterval } | null {
  if (!price) return null;
  const metaPlan = price.metadata?.techtiv_plan;
  const metaInterval = price.metadata?.techtiv_interval;
  if (isPlanKey(metaPlan) && isPlanInterval(metaInterval)) {
    return { plan: metaPlan, interval: metaInterval };
  }
  return parsePlanLookupKey(price.lookup_key);
}

function fromUnix(value: number | null | undefined): Date | null {
  return typeof value === "number" ? new Date(value * 1000) : null;
}

function customerIdOf(sub: Stripe.Subscription): string {
  return typeof sub.customer === "string" ? sub.customer : sub.customer.id;
}

/**
 * Copy one Stripe subscription into our table. Safe to run many times, in any order.
 * Returns null for a subscription that is not one of our plans.
 */
export async function syncSubscription(
  stripe: Stripe,
  stripeSub: Stripe.Subscription,
): Promise<{ id: string } | null> {
  const item = stripeSub.items.data[0];
  const parsed = planFromStripePrice(item?.price);
  if (!item || !parsed) return null;

  const status = mapStripeStatus(stripeSub.status);
  const periodStart = fromUnix(item.current_period_start);
  const periodEnd = fromUnix(item.current_period_end);
  const interval = parsed.interval === "year" ? "YEAR" : "MONTH";
  const cancelAtPeriodEnd =
    stripeSub.cancel_at_period_end || stripeSub.cancel_at != null;

  const existing = await prisma.subscription.findUnique({
    where: { stripeSubscriptionId: stripeSub.id },
    select: { id: true, plan: true, status: true, creditsResetAt: true },
  });

  if (!existing) {
    let email = stripeSub.metadata?.email?.trim().toLowerCase() ?? "";
    if (!email) {
      const customer = await stripe.customers.retrieve(customerIdOf(stripeSub));
      if (!("deleted" in customer && customer.deleted)) {
        email = customer.email?.trim().toLowerCase() ?? "";
      }
    }
    if (!email) {
      console.error("[billing] subscription without an email:", stripeSub.id);
      return null;
    }

    try {
      const created = await prisma.subscription.create({
        data: {
          email,
          userId: stripeSub.metadata?.userId || null,
          plan: parsed.plan,
          interval,
          status,
          stripeCustomerId: customerIdOf(stripeSub),
          stripeSubscriptionId: stripeSub.id,
          currentPeriodStart: periodStart,
          currentPeriodEnd: periodEnd,
          cancelAtPeriodEnd,
        },
        select: { id: true },
      });
      return created;
    } catch (error) {
      const code =
        error && typeof error === "object" && "code" in error
          ? String(error.code)
          : "";
      if (code !== "P2002") throw error;
      // A parallel webhook created it first. Fall through and update.
    }
  }

  const row =
    existing ??
    (await prisma.subscription.findUnique({
      where: { stripeSubscriptionId: stripeSub.id },
      select: { id: true, plan: true, status: true, creditsResetAt: true },
    }));
  if (!row) return null;

  const planChanged = row.plan !== parsed.plan;
  if (planChanged) {
    await applyPlanChange(row.id, parsed.plan);
  }

  // A plan moved between monthly and yearly needs its refill date set or cleared.
  let creditsResetAt = row.creditsResetAt;
  if (interval === "MONTH") {
    creditsResetAt = null;
  } else if (!creditsResetAt && periodStart && status === "ACTIVE") {
    creditsResetAt = nextRefillAt(periodStart, new Date(), periodEnd);
  }

  const updated = await prisma.subscription.update({
    where: { id: row.id },
    data: {
      interval,
      status,
      stripeCustomerId: customerIdOf(stripeSub),
      currentPeriodStart: periodStart,
      currentPeriodEnd: periodEnd,
      cancelAtPeriodEnd,
      creditsResetAt,
    },
  });

  if (status === "CANCELED" && row.status !== "CANCELED") {
    await expireAllCredits(row.id, "Plan ended");
  }

  // Package confirmation when the plan changes while still active.
  if (planChanged && status === "ACTIVE") {
    try {
      await issueSubscriberPackage({
        subscription: updated,
        reason: "change",
      });
    } catch (error) {
      console.error("[billing] package confirmation (change) failed:", error);
    }
  }

  return { id: row.id };
}

/** A paid invoice for a new or renewed period gives the plan its credits. */
export async function handleInvoicePaid(
  stripe: Stripe,
  invoice: Stripe.Invoice,
): Promise<void> {
  if (
    invoice.billing_reason !== "subscription_create" &&
    invoice.billing_reason !== "subscription_cycle"
  ) {
    return;
  }
  const ref = invoice.parent?.subscription_details?.subscription;
  const subscriptionId = typeof ref === "string" ? ref : ref?.id;
  if (!subscriptionId || !invoice.id) return;

  const stripeSub = await stripe.subscriptions.retrieve(subscriptionId);
  const row = await syncSubscription(stripe, stripeSub);
  if (!row) return;

  const item = stripeSub.items.data[0];
  const periodStart = fromUnix(item?.current_period_start);
  const periodEnd = fromUnix(item?.current_period_end);
  const parsed = planFromStripePrice(item?.price);
  const nextRefill =
    parsed?.interval === "year" && periodStart
      ? nextRefillAt(periodStart, new Date(), periodEnd)
      : null;

  await grantPeriodCredits({
    subscriptionId: row.id,
    invoiceId: invoice.id,
    nextRefill,
  });

  const subscription = await prisma.subscription.findUnique({
    where: { id: row.id },
  });
  if (!subscription) return;

  const amountCents = invoice.amount_paid ?? invoice.total ?? 0;
  const taxLines = (
    invoice as Stripe.Invoice & {
      total_tax_amounts?: Array<{ amount?: number | null }> | null;
    }
  ).total_tax_amounts;
  const taxCents =
    taxLines?.reduce((sum, t) => sum + (t.amount ?? 0), 0) ?? 0;

  try {
    await issueSubscriptionInvoice({
      subscription,
      stripeInvoiceId: invoice.id,
      amountCents,
      taxCents,
      currency: invoice.currency ?? "usd",
      periodStart,
      periodEnd,
      paidAt: fromUnix(invoice.status_transitions?.paid_at) ?? new Date(),
    });
  } catch (error) {
    console.error("[billing] subscription invoice failed:", error);
  }

  try {
    await issueSubscriberPackage({
      subscription,
      stripeInvoiceId: invoice.id,
      reason:
        invoice.billing_reason === "subscription_create" ? "start" : "renewal",
    });
  } catch (error) {
    console.error("[billing] package confirmation failed:", error);
  }
}

/** The newest plan for an account, whatever its state. */
export async function findLatestSubscription(email: string) {
  return prisma.subscription.findFirst({
    where: { email: email.trim().toLowerCase() },
    orderBy: { createdAt: "desc" },
  });
}
