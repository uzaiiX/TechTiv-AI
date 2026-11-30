import type { Metadata } from "next";
import { ManagePlanButton } from "@/components/pages/user/manage-plan-button";
import { PayNowButton } from "@/components/pages/user/pay-now-button";
import { GlassPanel } from "@/components/ui/glass-panel";
import { Button } from "@/components/ui/button";
import {
  ensurePaymentInvoices,
  ensureSubscriptionDocuments,
} from "@/lib/billing/billing-documents";
import { refillYearlyCreditsIfDue } from "@/lib/billing/credits";
import { getPlan, planPriceCents } from "@/lib/billing/plans";
import { readBillingSwitches } from "@/lib/billing/settings";
import { findLatestSubscription } from "@/lib/billing/subscriptions";
import { formatDateTime } from "@/lib/format-display";
import { prisma } from "@/lib/prisma";
import { requireUserSession } from "@/lib/session";

export const metadata: Metadata = {
  title: "Billing",
  robots: { index: false, follow: false },
};

type PageProps = {
  searchParams: Promise<{ payment?: string; plan?: string }>;
};

const LEDGER_LABELS: Record<string, string> = {
  PLAN_GRANT: "Blueprints added",
  PLAN_CHANGE: "Plan changed",
  ANALYSIS_USED: "Used for an analysis",
  ANALYSIS_REFUND: "Returned, analysis did not start",
  EXPIRED: "Unused blueprints ended",
  ADMIN_ADJUST: "Adjusted by our team",
};

function money(cents: number, currency: string): string {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: currency.toUpperCase(),
  }).format(cents / 100);
}

export default async function BillingPage({ searchParams }: PageProps) {
  const session = await requireUserSession();
  const query = await searchParams;
  const email = session.user.email.trim().toLowerCase();
  const switches = await readBillingSwitches();
  const paymentsOn = switches.paymentsEnabled;
  const plansOpen = switches.paymentsEnabled && switches.subscriptionsEnabled;

  let subscription = await findLatestSubscription(email);
  if (subscription?.status === "ACTIVE" && subscription.interval === "YEAR") {
    await refillYearlyCreditsIfDue(subscription.id);
    subscription = await findLatestSubscription(email);
  }
  const subscriptionPlan = getPlan(subscription?.plan);
  const ledger = subscription
    ? await prisma.creditLedger.findMany({
        where: { subscriptionId: subscription.id },
        orderBy: { createdAt: "desc" },
        take: 8,
        select: {
          id: true,
          delta: true,
          balanceAfter: true,
          reason: true,
          createdAt: true,
        },
      })
    : [];

  const payments = await prisma.payment.findMany({
    where: { email },
    orderBy: { createdAt: "desc" },
    take: 20,
    select: {
      id: true,
      amountCents: true,
      currency: true,
      status: true,
      paidAt: true,
      createdAt: true,
      analysisId: true,
      stripePaymentIntentId: true,
      analysis: { select: { domain: true } },
      billingDocuments: {
        where: { kind: "INVOICE", status: "ISSUED" },
        select: { id: true, number: true },
        take: 1,
      },
    },
  });

  if (subscription) {
    const existingPlanDocs = await prisma.billingDocument.count({
      where: { subscriptionId: subscription.id, status: "ISSUED" },
    });
    if (existingPlanDocs === 0) {
      await ensureSubscriptionDocuments(subscription);
    }
  }

  const planDocuments = subscription
    ? await prisma.billingDocument.findMany({
        where: {
          subscriptionId: subscription.id,
          status: "ISSUED",
        },
        orderBy: { issuedAt: "desc" },
        take: 20,
        select: {
          id: true,
          number: true,
          kind: true,
          amountCents: true,
          currency: true,
          issuedAt: true,
          paidAt: true,
        },
      })
    : [];
  const planInvoices = planDocuments.filter((doc) => doc.kind === "INVOICE");
  const planPackages = planDocuments.filter((doc) => doc.kind === "PACKAGE");
  const latestPackage = planPackages[0] ?? null;

  const issuedPaymentInvoices = await ensurePaymentInvoices(
    payments.map((row) => ({
      id: row.id,
      email,
      amountCents: row.amountCents,
      currency: row.currency,
      paidAt: row.paidAt,
      stripePaymentIntentId: row.stripePaymentIntentId,
      analysisId: row.analysisId,
      status: row.status,
      analysisDomain: row.analysis?.domain ?? null,
      hasInvoice: row.billingDocuments.length > 0,
    })),
  );

  const paymentsWithInvoices = payments.map((row) => {
    const invoice =
      row.billingDocuments[0] ??
      (issuedPaymentInvoices.get(row.id)
        ? {
            id: issuedPaymentInvoices.get(row.id)!.id,
            number: issuedPaymentInvoices.get(row.id)!.number,
          }
        : null);
    return { ...row, invoice };
  });

  const latest = paymentsWithInvoices[0] ?? null;
  const paid = latest?.status === "PAID";
  const pendingPayment =
    paymentsWithInvoices.find((row) => row.status === "PENDING") ?? null;
  const latestInvoice = latest?.invoice ?? null;

  return (
    <div className="space-y-6">
      <div>
        <p className="s-label">— Billing</p>
        <h1 className="mt-2 font-display text-3xl font-semibold text-text-primary">
          Billing
        </h1>
        <p className="mt-2 max-w-xl text-sm text-text-muted">
          The $5 charge covers one extra website analysis. It is not the full
          build. Your first blueprint stays free.
        </p>
      </div>

      {query.payment === "success" ? (
        <GlassPanel className="border-brand/30 bg-brand/5 p-4">
          <p className="text-sm text-text-primary">
            Payment received. If this page still says pending, it updates when
            Stripe confirms the charge.
          </p>
        </GlassPanel>
      ) : null}

      {query.payment === "cancel" ? (
        <GlassPanel className="p-4">
          <p className="text-sm text-text-muted">
            Checkout was not completed. You can pay when you are ready.
          </p>
        </GlassPanel>
      ) : null}

      {query.plan === "success" ? (
        <GlassPanel className="border-brand/30 bg-brand/5 p-4">
          <p className="text-sm text-text-primary">
            Thanks. Your plan is being set up. Your monthly blueprints show
            here as soon as Stripe confirms the payment, usually within a minute.
          </p>
        </GlassPanel>
      ) : null}

      {subscription && subscriptionPlan ? (
        <GlassPanel className="p-6">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-text-muted">
                Your plan
              </p>
              <p className="mt-2 font-display text-3xl font-semibold text-text-primary">
                {subscriptionPlan.name}
              </p>
              <p className="mt-1 text-sm text-text-muted">
                {money(
                  planPriceCents(
                    subscriptionPlan,
                    subscription.interval === "YEAR" ? "year" : "month",
                  ),
                  "usd",
                )}
                {subscription.interval === "YEAR" ? " per year" : " per month"}
              </p>
            </div>
            <div className="flex flex-col items-end gap-3">
              <span
                className={
                  subscription.status === "ACTIVE"
                    ? "rounded-full bg-brand/15 px-3 py-1 text-xs font-semibold text-brand"
                    : "rounded-full bg-bg-secondary px-3 py-1 text-xs font-semibold text-text-muted"
                }
              >
                {subscription.status === "ACTIVE"
                  ? subscription.cancelAtPeriodEnd
                    ? "Ends soon"
                    : "Active"
                  : subscription.status === "PAST_DUE"
                    ? "Payment failed"
                    : subscription.status === "CANCELED"
                      ? "Ended"
                      : "Waiting for payment"}
              </span>
              <div className="flex flex-wrap items-center justify-end gap-2">
                {latestPackage ? (
                  <Button
                    href={`/api/billing/documents/${latestPackage.id}/pdf`}
                    size="sm"
                    variant="outline"
                  >
                    Download plan confirmation
                  </Button>
                ) : null}
                <ManagePlanButton />
              </div>
            </div>
          </div>

          {subscription.status === "ACTIVE" || subscription.status === "PAST_DUE" ? (
            <dl className="mt-6 grid gap-3 text-sm sm:grid-cols-3">
              <div>
                <dt className="text-text-muted">Blueprints left</dt>
                <dd className="mt-1 font-medium text-text-primary">
                  {subscription.creditsRemaining} of {subscriptionPlan.creditsPerPeriod}
                </dd>
              </div>
              <div>
                <dt className="text-text-muted">
                  {subscription.cancelAtPeriodEnd ? "Plan ends" : "Renews"}
                </dt>
                <dd className="mt-1 font-medium text-text-primary">
                  {subscription.currentPeriodEnd
                    ? formatDateTime(subscription.currentPeriodEnd)
                    : "—"}
                </dd>
              </div>
              <div>
                <dt className="text-text-muted">Next refill</dt>
                <dd className="mt-1 font-medium text-text-primary">
                  {subscription.interval === "YEAR"
                    ? subscription.creditsResetAt
                      ? formatDateTime(subscription.creditsResetAt)
                      : "On renewal"
                    : subscription.currentPeriodEnd && !subscription.cancelAtPeriodEnd
                      ? formatDateTime(subscription.currentPeriodEnd)
                      : "—"}
                </dd>
              </div>
            </dl>
          ) : null}

          {subscription.status === "PAST_DUE" ? (
            <p className="mt-4 text-sm text-accent-rose">
              The last payment did not go through. Update your card in Manage
              billing to keep using your blueprints.
            </p>
          ) : null}
          {subscription.status === "CANCELED" && plansOpen ? (
            <div className="mt-4 flex items-center justify-between gap-3">
              <p className="text-sm text-text-muted">
                This plan has ended. Pick a plan to start again.
              </p>
              <Button href="/pricing#plans" size="sm">
                See plans
              </Button>
            </div>
          ) : null}

          {ledger.length > 0 ? (
            <div className="mt-6 border-t border-border-subtle pt-4">
              <p className="text-xs font-semibold uppercase tracking-wide text-text-muted">
                Recent blueprint activity
              </p>
              <ul className="mt-3 space-y-2 text-sm">
                {ledger.map((row) => (
                  <li key={row.id} className="flex items-center justify-between gap-3">
                    <span className="text-text-primary">
                      {LEDGER_LABELS[row.reason] ?? row.reason}
                    </span>
                    <span className="text-text-muted">
                      {row.delta > 0 ? `+${row.delta}` : row.delta} · {formatDateTime(row.createdAt)}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}

          {planInvoices.length > 0 ? (
            <div className="mt-6 border-t border-border-subtle pt-4">
              <p className="text-xs font-semibold uppercase tracking-wide text-text-muted">
                Plan invoices
              </p>
              <ul className="mt-3 space-y-2 text-sm">
                {planInvoices.map((doc) => (
                  <li
                    key={doc.id}
                    className="flex flex-wrap items-center justify-between gap-3"
                  >
                    <span className="text-text-primary">
                      {doc.number}
                      {" · "}
                      {money(doc.amountCents, doc.currency)}
                      {" · "}
                      {formatDateTime(doc.paidAt ?? doc.issuedAt)}
                    </span>
                    <Button
                      href={`/api/billing/documents/${doc.id}/pdf`}
                      size="sm"
                      variant="outline"
                    >
                      Download invoice
                    </Button>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </GlassPanel>
      ) : plansOpen ? (
        <GlassPanel className="p-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-text-muted">
                Monthly plans
              </p>
              <p className="mt-2 max-w-md text-sm text-text-muted">
                Get blueprints every month from $19, or save two months with a
                yearly plan.
              </p>
            </div>
            <Button href="/pricing#plans" size="sm">
              See plans
            </Button>
          </div>
        </GlassPanel>
      ) : null}

      <GlassPanel className="p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-text-muted">
              Next website analysis
            </p>
            <p className="mt-2 font-display text-4xl font-semibold text-text-primary">
              $5
            </p>
            <p className="mt-1 text-sm text-text-muted">One time</p>
          </div>
          <span
            className={
              paid
                ? "rounded-full bg-brand/15 px-3 py-1 text-xs font-semibold text-brand"
                : "rounded-full bg-bg-secondary px-3 py-1 text-xs font-semibold text-text-muted"
            }
          >
            {paid ? "Payment successful" : "Pending"}
          </span>
        </div>

        {paid && latest ? (
          <>
            <dl className="mt-6 grid gap-3 text-sm sm:grid-cols-3">
              <div>
                <dt className="text-text-muted">Amount</dt>
                <dd className="mt-1 font-medium text-text-primary">
                  {money(latest.amountCents, latest.currency)}
                </dd>
              </div>
              <div>
                <dt className="text-text-muted">Website</dt>
                <dd className="mt-1 font-medium text-text-primary">
                  {latest.analysis?.domain ?? "Next analysis"}
                </dd>
              </div>
              <div>
                <dt className="text-text-muted">Paid</dt>
                <dd className="mt-1 font-medium text-text-primary">
                  {formatDateTime(latest.paidAt ?? latest.createdAt)}
                </dd>
              </div>
            </dl>
            {latestInvoice ? (
              <div className="mt-4">
                <Button
                  href={`/api/billing/documents/${latestInvoice.id}/pdf`}
                  size="sm"
                  variant="outline"
                >
                  Download invoice {latestInvoice.number}
                </Button>
              </div>
            ) : null}
          </>
        ) : (
          <div className="mt-6 flex flex-wrap items-end justify-between gap-4">
            <p className="max-w-md text-sm text-text-muted">
              {paymentsOn
                ? "This charge is waiting. It pays for one more analysis, not the full product. Pay now to continue that research."
                : "Billing is off for now. Your first blueprint stays free, and no charge is shown."}
            </p>
            {paymentsOn ? (
              <PayNowButton analysisId={pendingPayment?.analysisId ?? null} />
            ) : null}
          </div>
        )}
      </GlassPanel>

      <div>
        <h2 className="font-display text-lg font-semibold text-text-primary">
          Payments
        </h2>
        {payments.length === 0 ? (
          <p className="mt-2 text-sm text-text-muted">No payments on this account yet.</p>
        ) : (
          <ul className="mt-3 space-y-3">
            {paymentsWithInvoices.map((row) => {
              const successful = row.status === "PAID";
              const pending = row.status === "PENDING";
              return (
                <li key={row.id}>
                  <GlassPanel className="flex flex-wrap items-center justify-between gap-3 p-4">
                    <div>
                      <p className="font-medium text-text-primary">
                        {row.analysis?.domain ?? "Next website analysis"}
                      </p>
                      <p className="mt-1 text-sm text-text-muted">
                        {money(row.amountCents || 500, row.currency)}
                        {" · "}
                        {formatDateTime(row.paidAt ?? row.createdAt)}
                        {row.invoice ? ` · ${row.invoice.number}` : ""}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-3">
                      <span className="text-sm text-text-primary">
                        {successful
                          ? "Payment successful"
                          : pending
                            ? "Pending"
                            : row.status === "REFUNDED"
                              ? "Refunded"
                              : "Not completed"}
                      </span>
                      {successful && row.invoice ? (
                        <Button
                          href={`/api/billing/documents/${row.invoice.id}/pdf`}
                          size="sm"
                          variant="outline"
                        >
                          Download invoice
                        </Button>
                      ) : null}
                      {pending && paymentsOn ? (
                        <PayNowButton analysisId={row.analysisId} />
                      ) : null}
                    </div>
                  </GlassPanel>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}
