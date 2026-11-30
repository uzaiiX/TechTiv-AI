import type { BillingDocument, Payment, Subscription } from "@/lib/generated/prisma/client";
import { billingCompany } from "@/lib/billing/company";
import { nextDocumentNumber } from "@/lib/billing/document-numbers";
import { getPlan, monthsFreeOnYearly, planPriceCents } from "@/lib/billing/plans";
import { prisma } from "@/lib/prisma";

export type BillingLineItem = {
  description: string;
  quantity: number;
  unitAmountCents: number;
  amountCents: number;
};

export type InvoiceMeta = {
  customerName?: string | null;
  paymentMethodLabel?: string | null;
  memo?: string | null;
  planName?: string | null;
  planKey?: string | null;
  interval?: "month" | "year" | null;
  domain?: string | null;
  manageUrl?: string | null;
};

export type PackageMeta = {
  planKey: string;
  planName: string;
  interval: "month" | "year";
  creditsPerPeriod: number;
  seats: number;
  features: string[];
  yearlySavingsCents?: number | null;
  manageUrl?: string | null;
  memo?: string | null;
};

function appBaseUrl(): string {
  return (
    process.env.NEXT_PUBLIC_APP_URL?.trim() ||
    process.env.BETTER_AUTH_URL?.trim() ||
    "http://localhost:3000"
  ).replace(/\/$/, "");
}

/**
 * Backfill plan invoice + package confirmation for subscriptions that
 * started before Phase 2 (no BillingDocument rows yet).
 */
export async function ensureSubscriptionDocuments(
  subscription: Subscription,
): Promise<{ invoices: BillingDocument[]; packages: BillingDocument[] }> {
  if (
    subscription.status !== "ACTIVE" &&
    subscription.status !== "PAST_DUE"
  ) {
    return { invoices: [], packages: [] };
  }

  const grants = await prisma.creditLedger.findMany({
    where: {
      subscriptionId: subscription.id,
      reason: "PLAN_GRANT",
      stripeInvoiceId: { not: null },
    },
    orderBy: { createdAt: "desc" },
    take: 12,
    select: { stripeInvoiceId: true, createdAt: true },
  });

  const plan = getPlan(subscription.plan);
  const interval = subscription.interval === "YEAR" ? "year" : "month";
  const amountCents = plan ? planPriceCents(plan, interval) : 0;
  const invoices: BillingDocument[] = [];
  const packages: BillingDocument[] = [];

  const invoiceIds = [
    ...new Set(
      grants
        .map((g) => g.stripeInvoiceId)
        .filter((id): id is string => Boolean(id)),
    ),
  ];

  // No Stripe invoice on ledger (rare) — still create one stable local pair.
  if (invoiceIds.length === 0) {
    invoiceIds.push(`local_sub_${subscription.id}`);
  }

  for (const stripeInvoiceId of invoiceIds) {
    try {
      const invoice = await issueSubscriptionInvoice({
        subscription,
        stripeInvoiceId,
        amountCents,
        periodStart: subscription.currentPeriodStart,
        periodEnd: subscription.currentPeriodEnd,
        paidAt: subscription.currentPeriodStart ?? subscription.createdAt,
      });
      if (invoice) invoices.push(invoice);
    } catch (error) {
      console.error(
        "[billing] ensure subscription invoice failed:",
        subscription.id,
        stripeInvoiceId,
        error,
      );
    }

    try {
      const pkg = await issueSubscriberPackage({
        subscription,
        stripeInvoiceId,
        reason: "start",
      });
      if (pkg) packages.push(pkg);
    } catch (error) {
      console.error(
        "[billing] ensure subscription package failed:",
        subscription.id,
        stripeInvoiceId,
        error,
      );
    }
  }

  return { invoices, packages };
}

/** Issue invoice rows for paid $5 payments that are still missing one. */
export async function ensurePaymentInvoices(
  payments: Array<
    Pick<
      Payment,
      | "id"
      | "email"
      | "amountCents"
      | "currency"
      | "paidAt"
      | "stripePaymentIntentId"
      | "analysisId"
      | "status"
    > & {
      analysisDomain?: string | null;
      hasInvoice?: boolean;
    }
  >,
): Promise<Map<string, BillingDocument>> {
  const map = new Map<string, BillingDocument>();
  for (const payment of payments) {
    if (payment.status !== "PAID" || payment.hasInvoice) continue;
    try {
      const doc = await issuePaymentInvoice(payment);
      map.set(payment.id, doc);
    } catch (error) {
      console.error("[billing] ensure payment invoice failed:", payment.id, error);
    }
  }
  return map;
}

/** Create an invoice for a paid $5 blueprint unlock. Idempotent per payment. */
export async function issuePaymentInvoice(
  payment: Pick<
    Payment,
    | "id"
    | "email"
    | "amountCents"
    | "currency"
    | "paidAt"
    | "stripePaymentIntentId"
    | "analysisId"
  > & { analysisDomain?: string | null },
): Promise<BillingDocument> {
  const existing = await prisma.billingDocument.findUnique({
    where: { paymentId_kind: { paymentId: payment.id, kind: "INVOICE" } },
  });
  if (existing) return existing;

  const amount = payment.amountCents || 500;
  const domain = payment.analysisDomain?.trim() || null;
  const lineItems: BillingLineItem[] = [
    {
      description: domain
        ? `TechTivAI blueprint analysis — ${domain}`
        : "TechTivAI blueprint analysis (one website)",
      quantity: 1,
      unitAmountCents: amount,
      amountCents: amount,
    },
  ];

  const number = await nextDocumentNumber("INV");
  try {
    return await prisma.billingDocument.create({
      data: {
        number,
        kind: "INVOICE",
        status: "ISSUED",
        email: payment.email.trim().toLowerCase(),
        currency: payment.currency || "usd",
        amountCents: amount,
        taxCents: 0,
        subtotalCents: amount,
        lineItems,
        meta: {
          domain,
          memo: "One-time charge for one extra website analysis.",
          manageUrl: `${appBaseUrl()}/dashboard/billing`,
        } satisfies InvoiceMeta,
        paidAt: payment.paidAt ?? new Date(),
        paymentId: payment.id,
        stripePaymentIntentId: payment.stripePaymentIntentId,
        analysisId: payment.analysisId,
      },
    });
  } catch (error) {
    const code =
      error && typeof error === "object" && "code" in error
        ? String(error.code)
        : "";
    if (code === "P2002") {
      const again = await prisma.billingDocument.findUnique({
        where: { paymentId_kind: { paymentId: payment.id, kind: "INVOICE" } },
      });
      if (again) return again;
    }
    throw error;
  }
}

/** Create an invoice for a Stripe subscription invoice.paid event. Idempotent. */
export async function issueSubscriptionInvoice(input: {
  subscription: Subscription;
  stripeInvoiceId: string;
  amountCents: number;
  taxCents?: number;
  currency?: string;
  periodStart?: Date | null;
  periodEnd?: Date | null;
  paymentMethodLabel?: string | null;
  paidAt?: Date | null;
}): Promise<BillingDocument | null> {
  const existing = await prisma.billingDocument.findUnique({
    where: {
      stripeInvoiceId_kind: {
        stripeInvoiceId: input.stripeInvoiceId,
        kind: "INVOICE",
      },
    },
  });
  if (existing) return existing;

  const plan = getPlan(input.subscription.plan);
  const interval =
    input.subscription.interval === "YEAR" ? "year" : "month";
  const planName = plan?.name ?? input.subscription.plan;
  const amount = Math.max(0, input.amountCents);
  const tax = Math.max(0, input.taxCents ?? 0);
  const subtotal = Math.max(0, amount - tax);
  const credits = plan?.creditsPerPeriod ?? input.subscription.creditsGranted;

  const lineItems: BillingLineItem[] = [
    {
      description:
        interval === "year"
          ? `TechTivAI ${planName} plan — yearly (${credits} blueprints / month)`
          : `TechTivAI ${planName} plan — monthly (${credits} blueprints)`,
      quantity: 1,
      unitAmountCents: subtotal,
      amountCents: subtotal,
    },
  ];

  const number = await nextDocumentNumber("INV");
  try {
    return await prisma.billingDocument.create({
      data: {
        number,
        kind: "INVOICE",
        status: "ISSUED",
        email: input.subscription.email,
        userId: input.subscription.userId,
        currency: input.currency || "usd",
        amountCents: amount,
        taxCents: tax,
        subtotalCents: subtotal,
        lineItems,
        meta: {
          planKey: input.subscription.plan,
          planName,
          interval,
          paymentMethodLabel: input.paymentMethodLabel ?? null,
          memo:
            interval === "year"
              ? "Yearly plans refill blueprint credits each month for the billed year."
              : "Monthly plan renewal.",
          manageUrl: `${appBaseUrl()}/dashboard/billing`,
        } satisfies InvoiceMeta,
        periodStart: input.periodStart ?? input.subscription.currentPeriodStart,
        periodEnd: input.periodEnd ?? input.subscription.currentPeriodEnd,
        paidAt: input.paidAt ?? new Date(),
        subscriptionId: input.subscription.id,
        stripeInvoiceId: input.stripeInvoiceId,
      },
    });
  } catch (error) {
    const code =
      error && typeof error === "object" && "code" in error
        ? String(error.code)
        : "";
    if (code === "P2002") {
      return prisma.billingDocument.findUnique({
        where: {
          stripeInvoiceId_kind: {
            stripeInvoiceId: input.stripeInvoiceId,
            kind: "INVOICE",
          },
        },
      });
    }
    throw error;
  }
}

/**
 * Issue a subscriber package confirmation.
 * Deduped by stripeInvoiceId+PACKAGE when invoice id is present; otherwise creates a new PKG.
 */
export async function issueSubscriberPackage(input: {
  subscription: Subscription;
  stripeInvoiceId?: string | null;
  reason: "start" | "renewal" | "change";
}): Promise<BillingDocument | null> {
  const plan = getPlan(input.subscription.plan);
  if (!plan) return null;

  const interval =
    input.subscription.interval === "YEAR" ? "year" : "month";
  const priceCents = planPriceCents(plan, interval);
  const yearlySavings =
    interval === "year"
      ? plan.monthlyCents * 12 - plan.yearlyCents
      : null;

  if (input.stripeInvoiceId) {
    const existing = await prisma.billingDocument.findUnique({
      where: {
        stripeInvoiceId_kind: {
          stripeInvoiceId: input.stripeInvoiceId,
          kind: "PACKAGE",
        },
      },
    });
    if (existing) return existing;
  }

  const number = await nextDocumentNumber("PKG");
  const meta: PackageMeta = {
    planKey: plan.key,
    planName: plan.name,
    interval,
    creditsPerPeriod: plan.creditsPerPeriod,
    seats: plan.seats,
    features: [...plan.features],
    yearlySavingsCents: yearlySavings,
    manageUrl: `${appBaseUrl()}/dashboard/billing`,
    memo:
      input.reason === "change"
        ? "Your plan was updated. This confirmation replaces the previous package terms."
        : input.reason === "renewal"
          ? "Your plan renewed successfully."
          : "Welcome — your TechTivAI plan is active.",
  };

  try {
    return await prisma.billingDocument.create({
      data: {
        number,
        kind: "PACKAGE",
        status: "ISSUED",
        email: input.subscription.email,
        userId: input.subscription.userId,
        currency: "usd",
        amountCents: priceCents,
        taxCents: 0,
        subtotalCents: priceCents,
        lineItems: [
          {
            description: `${plan.name} · ${interval === "year" ? "Yearly" : "Monthly"}`,
            quantity: 1,
            unitAmountCents: priceCents,
            amountCents: priceCents,
          },
        ] satisfies BillingLineItem[],
        meta,
        periodStart: input.subscription.currentPeriodStart,
        periodEnd: input.subscription.currentPeriodEnd,
        paidAt: new Date(),
        subscriptionId: input.subscription.id,
        stripeInvoiceId: input.stripeInvoiceId ?? undefined,
      },
    });
  } catch (error) {
    const code =
      error && typeof error === "object" && "code" in error
        ? String(error.code)
        : "";
    if (code === "P2002" && input.stripeInvoiceId) {
      return prisma.billingDocument.findUnique({
        where: {
          stripeInvoiceId_kind: {
            stripeInvoiceId: input.stripeInvoiceId,
            kind: "PACKAGE",
          },
        },
      });
    }
    throw error;
  }
}

export function billingDocumentToInvoicePayload(doc: BillingDocument) {
  const company = billingCompany();
  const meta = (doc.meta ?? {}) as InvoiceMeta;
  const lineItems = doc.lineItems as BillingLineItem[];
  return {
    number: doc.number,
    status: "Paid",
    email: doc.email,
    customerName: meta.customerName ?? null,
    currency: doc.currency,
    amountCents: doc.amountCents,
    taxCents: doc.taxCents,
    subtotalCents: doc.subtotalCents,
    lineItems,
    periodStart: doc.periodStart?.toISOString() ?? null,
    periodEnd: doc.periodEnd?.toISOString() ?? null,
    paidAt: (doc.paidAt ?? doc.issuedAt).toISOString(),
    issuedAt: doc.issuedAt.toISOString(),
    paymentMethodLabel: meta.paymentMethodLabel ?? null,
    stripeInvoiceId: doc.stripeInvoiceId,
    stripePaymentIntentId: doc.stripePaymentIntentId,
    memo: meta.memo ?? null,
    planName: meta.planName ?? null,
    domain: meta.domain ?? null,
    manageUrl: meta.manageUrl ?? `${appBaseUrl()}/dashboard/billing`,
    company,
  };
}

export function billingDocumentToPackagePayload(doc: BillingDocument) {
  const company = billingCompany();
  const meta = (doc.meta ?? {}) as PackageMeta;
  const plan = getPlan(meta.planKey);
  return {
    number: doc.number,
    email: doc.email,
    issuedAt: doc.issuedAt.toISOString(),
    periodStart: doc.periodStart?.toISOString() ?? null,
    periodEnd: doc.periodEnd?.toISOString() ?? null,
    amountCents: doc.amountCents,
    currency: doc.currency,
    planKey: meta.planKey,
    planName: meta.planName ?? plan?.name ?? "Plan",
    interval: meta.interval ?? "month",
    creditsPerPeriod: meta.creditsPerPeriod ?? plan?.creditsPerPeriod ?? 0,
    seats: meta.seats ?? plan?.seats ?? 1,
    features: meta.features ?? (plan ? [...plan.features] : []),
    yearlySavingsCents: meta.yearlySavingsCents ?? null,
    monthsFreeOnYearly: plan ? monthsFreeOnYearly(plan) : 2,
    manageUrl: meta.manageUrl ?? `${appBaseUrl()}/dashboard/billing`,
    memo: meta.memo ?? null,
    company,
  };
}
