"use client";

import { useState } from "react";
import Link from "next/link";
import {
  IntervalToggle,
  type BillingInterval,
} from "@/components/pages/pricing/interval-toggle";
import {
  SELF_SERVE_PLANS,
  monthsFreeOnYearly,
  planPriceCents,
  type PlanKey,
  type SelfServePlan,
} from "@/lib/billing/plans";
import { cn } from "@/lib/utils";

/** The analysis a visitor was about to start when they chose to look at plans. */
export type WaitingAnalysis = {
  analysisId: string;
  guestAccessToken: string | null;
};

export type CurrentPlanSummary = {
  plan: PlanKey;
  interval: BillingInterval;
};

function dollars(cents: number): string {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: cents % 100 === 0 ? 0 : 2,
  }).format(cents / 100);
}

async function postForUrl(url: string, body?: unknown): Promise<string> {
  const response = await fetch(url, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = (await response.json().catch(() => ({}))) as {
    url?: string;
    error?: string;
  };
  if (!response.ok || !data.url) {
    throw new Error(data.error ?? "Something went wrong. Try again.");
  }
  return data.url;
}

function PlanCard({
  plan,
  interval,
  signedIn,
  signInHref,
  current,
  busyKey,
  onSubscribe,
  onManage,
}: {
  plan: SelfServePlan;
  interval: BillingInterval;
  signedIn: boolean;
  signInHref: string;
  current: CurrentPlanSummary | null;
  busyKey: string | null;
  onSubscribe: (plan: PlanKey) => void;
  onManage: () => void;
}) {
  const cents = planPriceCents(plan, interval);
  const perMonth = interval === "year" ? cents / 12 : cents;
  const isCurrent = current?.plan === plan.key;
  const busy = busyKey === plan.key || busyKey === "manage";

  let action: React.ReactNode;
  if (!signedIn) {
    action = (
      <Link
        href={signInHref}
        className={cn(
          "block rounded-[10px] py-3.5 text-center text-[0.9rem] font-bold no-underline transition-all duration-200",
          plan.featured
            ? "btn-lime"
            : "border border-border-subtle text-text-body hover:border-brand-cyan hover:text-brand",
        )}
      >
        Sign in to subscribe
      </Link>
    );
  } else if (current) {
    action = (
      <button
        type="button"
        disabled={busy}
        onClick={onManage}
        className="block w-full rounded-[10px] border border-border-subtle py-3.5 text-center text-[0.9rem] font-bold text-text-body transition-all duration-200 hover:border-brand-cyan hover:text-brand disabled:opacity-60"
      >
        {busy ? "Opening…" : isCurrent ? "Manage your plan" : "Switch in billing"}
      </button>
    );
  } else {
    action = (
      <button
        type="button"
        disabled={busy}
        onClick={() => onSubscribe(plan.key)}
        className={cn(
          "block w-full rounded-[10px] py-3.5 text-center text-[0.9rem] font-bold transition-all duration-200 disabled:opacity-60",
          plan.featured
            ? "btn-lime"
            : "border border-border-subtle text-text-body hover:border-brand-cyan hover:text-brand",
        )}
      >
        {busy ? "Opening checkout…" : `Choose ${plan.name}`}
      </button>
    );
  }

  return (
    <div
      className={cn(
        "relative flex h-full flex-col overflow-hidden rounded-surface-xl border bg-surface-card p-8 sm:p-9",
        plan.featured
          ? "border-accent-lime/30 bg-gradient-to-br from-accent-lime/[0.04] to-surface-card shadow-[0_0_60px_var(--shadow-lime)]"
          : "border-border-subtle",
      )}
    >
      {isCurrent ? (
        <div className="absolute top-0 right-6 rounded-b-lg bg-brand-cyan px-3.5 py-1.5 text-[0.68rem] font-extrabold tracking-[1px] text-on-accent">
          YOUR PLAN
        </div>
      ) : plan.featured ? (
        <div className="absolute top-0 right-6 rounded-b-lg bg-accent-lime px-3.5 py-1.5 text-[0.68rem] font-extrabold tracking-[1px] text-on-accent">
          ★ MOST CHOSEN
        </div>
      ) : null}

      <p className="mb-5 text-[0.7rem] font-bold tracking-[3px] text-text-muted uppercase">
        {plan.name}
      </p>

      <div className="mb-1 flex items-baseline gap-1 font-display">
        <span className="text-[3rem] leading-none font-bold price-num">
          {dollars(cents)}
        </span>
        <span className="text-[0.85rem] text-text-muted">
          {interval === "year" ? "/year" : "/month"}
        </span>
      </div>
      <p className="min-h-5 text-xs text-text-muted">
        {interval === "year"
          ? `${dollars(Math.round(perMonth))} a month, ${monthsFreeOnYearly(plan)} months free`
          : `${plan.creditsPerPeriod} blueprints every month`}
      </p>

      <p className="mt-4 mb-6 text-[0.88rem] text-text-muted">{plan.tagline}</p>
      <hr className="mb-6 border-0 border-t border-border-subtle" />

      <ul className="flex-1 space-y-3">
        {plan.features.map((feature) => (
          <li
            key={feature}
            className="flex items-start gap-2.5 text-[0.85rem] leading-normal text-text-muted"
          >
            <span className="mt-0.5 shrink-0 text-[0.8rem] text-brand">✓</span>
            {feature}
          </li>
        ))}
      </ul>

      <div className="mt-8">{action}</div>
    </div>
  );
}

export function SelfServePlans({
  signedIn,
  current,
  notice,
  waitingAnalysis = null,
}: {
  signedIn: boolean;
  current: CurrentPlanSummary | null;
  notice?: string | null;
  waitingAnalysis?: WaitingAnalysis | null;
}) {
  // After sign-in the visitor comes back here with the same analysis still waiting.
  const returnQuery = waitingAnalysis
    ? `?analysisId=${encodeURIComponent(waitingAnalysis.analysisId)}${
        waitingAnalysis.guestAccessToken
          ? `&token=${encodeURIComponent(waitingAnalysis.guestAccessToken)}`
          : ""
      }`
    : "";
  const signInHref = `/login?callbackUrl=${encodeURIComponent(`/pricing${returnQuery}`)}`;
  const [interval, setInterval] = useState<BillingInterval>(
    current?.interval ?? "month",
  );
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function run(key: string, url: string, body?: unknown) {
    setBusyKey(key);
    setError(null);
    try {
      window.location.assign(await postForUrl(url, body));
    } catch (err) {
      setBusyKey(null);
      setError(err instanceof Error ? err.message : "Something went wrong.");
    }
  }

  return (
    <div>
      <div className="mb-8 flex flex-wrap items-center gap-4">
        <IntervalToggle value={interval} onChange={setInterval} />
        <p className="text-sm text-text-muted">
          Your first blueprint is free. Extra blueprints are $5 each.
        </p>
      </div>

      {waitingAnalysis ? (
        <p className="mb-6 rounded-xl border border-brand-cyan/30 bg-brand-cyan/10 px-4 py-3 text-sm text-text-primary">
          Your analysis is waiting. Pick a plan and we will take you back to it
          as soon as you pay. If you close this page, start it from your portal.
        </p>
      ) : null}
      {notice ? (
        <p className="mb-6 rounded-xl border border-border-subtle bg-surface-card px-4 py-3 text-sm text-text-muted">
          {notice}
        </p>
      ) : null}
      {error ? (
        <p className="mb-6 rounded-xl border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive">
          {error}
        </p>
      ) : null}

      <div className="grid gap-5 lg:grid-cols-3">
        {SELF_SERVE_PLANS.map((plan) => (
          <PlanCard
            key={plan.key}
            plan={plan}
            interval={interval}
            signedIn={signedIn}
            signInHref={signInHref}
            current={current}
            busyKey={busyKey}
            onSubscribe={(key) =>
              void run(key, "/api/payments/subscribe", {
                plan: key,
                interval,
                ...(waitingAnalysis
                  ? {
                      analysisId: waitingAnalysis.analysisId,
                      guestAccessToken: waitingAnalysis.guestAccessToken ?? undefined,
                    }
                  : {}),
              })
            }
            onManage={() => void run("manage", "/api/payments/portal")}
          />
        ))}
      </div>

      <p className="mt-6 text-sm text-text-muted">
        Plan blueprints refill every month and do not roll over. Yearly plans
        are billed once and still refill every month. Cancel any time from
        your billing page.
      </p>
    </div>
  );
}
