"use client";

import { useState } from "react";
import { AlertCircle } from "lucide-react";
import { AdminPageHeader } from "@/components/pages/admin/admin-page-header";
import { Button } from "@/components/ui/button";
import { GlassPanel } from "@/components/ui/glass-panel";

export type AdminPaymentRow = {
  id: string;
  email: string;
  domain: string | null;
  amountCents: number;
  currency: string;
  status: string;
  invoiceNumber: string | null;
  createdAt: string;
  paidAt: string | null;
  consumedAt: string | null;
};

export type AdminSubscriptionRow = {
  id: string;
  email: string;
  plan: string;
  interval: string;
  status: string;
  creditsRemaining: number;
  creditsGranted: number;
  currentPeriodEnd: string | null;
  cancelAtPeriodEnd: boolean;
};

type AdminPaymentsManagerProps = {
  initialEnabled: boolean;
  initialPlansEnabled: boolean;
  stripeConfigured: boolean;
  stripePlansConfigured: boolean;
  payments: AdminPaymentRow[];
  subscriptions: AdminSubscriptionRow[];
};

function money(cents: number, currency: string): string {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: currency.toUpperCase(),
  }).format(cents / 100);
}

export function AdminPaymentsManager({
  initialEnabled,
  initialPlansEnabled,
  stripeConfigured,
  stripePlansConfigured,
  payments,
  subscriptions,
}: AdminPaymentsManagerProps) {
  const [enabled, setEnabled] = useState(initialEnabled);
  const [plansEnabled, setPlansEnabled] = useState(initialPlansEnabled);
  const [saving, setSaving] = useState<"payments" | "plans" | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function save(field: "payments" | "plans", next: boolean) {
    setSaving(field);
    setError(null);
    try {
      const response = await fetch("/api/admin/billing", {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(
          field === "payments"
            ? { paymentsEnabled: next }
            : { subscriptionsEnabled: next },
        ),
      });
      const body = (await response.json()) as {
        paymentsEnabled?: boolean;
        subscriptionsEnabled?: boolean;
        error?: string;
      };
      if (
        !response.ok ||
        typeof body.paymentsEnabled !== "boolean" ||
        typeof body.subscriptionsEnabled !== "boolean"
      ) {
        throw new Error(body.error ?? "Could not update billing");
      }
      setEnabled(body.paymentsEnabled);
      setPlansEnabled(body.subscriptionsEnabled);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update billing");
    } finally {
      setSaving(null);
    }
  }

  return (
    <div className="space-y-6">
      <AdminPageHeader
        label="Settings"
        title="Payments"
        description="Turn the next-website charge and the monthly plans on or off. Off keeps the current flow, with no pay step for visitors."
      />

      {error ? (
        <div className="flex items-center gap-2 rounded-xl border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive">
          <AlertCircle size={16} />
          {error}
        </div>
      ) : null}

      <GlassPanel className="flex flex-col gap-4 p-6 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="font-display text-lg font-semibold text-text-primary">
            {enabled ? "Payments are on" : "Payments are off"}
          </p>
          <p className="mt-1 max-w-xl text-sm text-text-muted">
            {enabled
              ? "The first blueprint stays free. A later new website asks for payment before research starts."
              : "Visitors do not see a pay step. Analyses start the way they do today."}
          </p>
          {enabled && !stripeConfigured ? (
            <p className="mt-2 text-sm text-destructive">
              Stripe keys are missing. Set STRIPE_SECRET_KEY, STRIPE_WEBHOOK_SECRET, and STRIPE_BLUEPRINT_PRICE_ID on the web app before visitors can pay.
            </p>
          ) : null}
        </div>
        <Button
          type="button"
          variant={enabled ? "outline" : "primary"}
          disabled={saving !== null}
          onClick={() => void save("payments", !enabled)}
        >
          {saving === "payments" ? "Saving…" : enabled ? "Turn off" : "Turn on"}
        </Button>
      </GlassPanel>

      <GlassPanel className="flex flex-col gap-4 p-6 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="font-display text-lg font-semibold text-text-primary">
            {plansEnabled ? "Monthly and yearly plans are on" : "Monthly and yearly plans are off"}
          </p>
          <p className="mt-1 max-w-xl text-sm text-text-muted">
            {plansEnabled
              ? "The pricing page shows the Solo, Pro and Agency plans and visitors can pay for them. Plan blueprints are used before a $5 payment."
              : "The pricing page hides the self-serve plans. Done-for-you and AI agent plans still send people to a consultant."}
          </p>
          {plansEnabled && !enabled ? (
            <p className="mt-2 text-sm text-destructive">
              Plans stay hidden while payments are off, because plan blueprints are spent by the payments step. Turn payments on too.
            </p>
          ) : null}
          {plansEnabled && !stripePlansConfigured ? (
            <p className="mt-2 text-sm text-destructive">
              Stripe keys are missing. Set STRIPE_SECRET_KEY and STRIPE_WEBHOOK_SECRET on the web app before visitors can subscribe.
            </p>
          ) : null}
        </div>
        <Button
          type="button"
          variant={plansEnabled ? "outline" : "primary"}
          disabled={saving !== null}
          onClick={() => void save("plans", !plansEnabled)}
        >
          {saving === "plans" ? "Saving…" : plansEnabled ? "Turn off" : "Turn on"}
        </Button>
      </GlassPanel>

      <div>
        <h2 className="font-display text-lg font-semibold text-text-primary">
          Plan subscribers
        </h2>
        <GlassPanel className="mt-3 overflow-x-auto p-0">
          <table className="w-full min-w-[640px] text-left text-sm">
            <thead className="border-b border-border-subtle text-text-muted">
              <tr>
                <th className="px-4 py-3 font-medium">Email</th>
                <th className="px-4 py-3 font-medium">Plan</th>
                <th className="px-4 py-3 font-medium">Status</th>
                <th className="px-4 py-3 font-medium">Blueprints left</th>
                <th className="px-4 py-3 font-medium">Period ends</th>
              </tr>
            </thead>
            <tbody>
              {subscriptions.length === 0 ? (
                <tr>
                  <td className="px-4 py-6 text-text-muted" colSpan={5}>
                    No plan subscribers yet.
                  </td>
                </tr>
              ) : (
                subscriptions.map((row) => (
                  <tr key={row.id} className="border-b border-border-subtle/70 last:border-0">
                    <td className="px-4 py-3 text-text-primary">{row.email}</td>
                    <td className="px-4 py-3 text-text-primary">
                      {row.plan} · {row.interval === "YEAR" ? "yearly" : "monthly"}
                    </td>
                    <td className="px-4 py-3 text-text-primary">
                      {row.status}
                      {row.cancelAtPeriodEnd ? " (cancels)" : ""}
                    </td>
                    <td className="px-4 py-3 text-text-muted">
                      {row.creditsRemaining} of {row.creditsGranted}
                    </td>
                    <td className="px-4 py-3 text-text-muted">
                      {row.currentPeriodEnd
                        ? new Date(row.currentPeriodEnd).toLocaleDateString("en-US")
                        : "—"}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </GlassPanel>
      </div>

      <h2 className="font-display text-lg font-semibold text-text-primary">
        $5 payments
      </h2>

      <GlassPanel className="overflow-x-auto p-0">
        <table className="w-full min-w-[640px] text-left text-sm">
          <thead className="border-b border-border-subtle text-text-muted">
            <tr>
              <th className="px-4 py-3 font-medium">Email</th>
              <th className="px-4 py-3 font-medium">Website</th>
              <th className="px-4 py-3 font-medium">Amount</th>
              <th className="px-4 py-3 font-medium">Invoice</th>
              <th className="px-4 py-3 font-medium">Status</th>
              <th className="px-4 py-3 font-medium">Used</th>
            </tr>
          </thead>
          <tbody>
            {payments.length === 0 ? (
              <tr>
                <td className="px-4 py-6 text-text-muted" colSpan={6}>
                  No payments yet.
                </td>
              </tr>
            ) : (
              payments.map((row) => (
                <tr key={row.id} className="border-b border-border-subtle/70 last:border-0">
                  <td className="px-4 py-3 text-text-primary">{row.email}</td>
                  <td className="px-4 py-3 text-text-muted">{row.domain ?? "—"}</td>
                  <td className="px-4 py-3 text-text-primary">
                    {money(row.amountCents, row.currency)}
                  </td>
                  <td className="px-4 py-3 text-text-muted">
                    {row.invoiceNumber ?? "—"}
                  </td>
                  <td className="px-4 py-3 text-text-primary">{row.status}</td>
                  <td className="px-4 py-3 text-text-muted">
                    {row.consumedAt ? "Yes" : "No"}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </GlassPanel>
    </div>
  );
}
