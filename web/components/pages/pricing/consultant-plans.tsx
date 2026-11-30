"use client";

import { useState } from "react";
import Link from "next/link";
import {
  IntervalToggle,
  type BillingInterval,
} from "@/components/pages/pricing/interval-toggle";
import {
  consultantPlanContactHref,
  type ConsultantPlan,
} from "@/lib/consultant-plans";
import { formatCurrency } from "@/lib/pricing";
import { cn } from "@/lib/utils";

function PlanCard({
  plan,
  interval,
}: {
  plan: ConsultantPlan;
  interval: BillingInterval;
}) {
  const custom = plan.monthly === null;
  const price = interval === "year" ? plan.yearly : plan.monthly;

  return (
    <div
      className={cn(
        "relative flex h-full flex-col overflow-hidden rounded-surface-xl border bg-surface-card p-8 sm:p-9",
        plan.featured
          ? "border-accent-lime/30 bg-gradient-to-br from-accent-lime/[0.04] to-surface-card shadow-[0_0_60px_var(--shadow-lime)]"
          : "border-border-subtle",
      )}
    >
      {plan.badge ? (
        <div className="absolute top-0 right-6 rounded-b-lg bg-accent-lime px-3.5 py-1.5 text-[0.68rem] font-extrabold tracking-[1px] text-on-accent">
          {plan.badge}
        </div>
      ) : null}

      <p className="mb-5 text-[0.7rem] font-bold tracking-[3px] text-text-muted uppercase">
        {plan.name}
      </p>

      {custom || price === null ? (
        <p className="mb-1 font-display text-[2.5rem] leading-none font-bold text-text-primary">
          Custom
        </p>
      ) : (
        <div className="mb-1 flex items-baseline gap-1 font-display">
          <span className="text-[3rem] leading-none font-bold price-num">
            {formatCurrency(price)}
          </span>
          <span className="text-[0.85rem] text-text-muted">
            {interval === "year" ? "/year" : "/month"}
          </span>
        </div>
      )}

      <p className="min-h-5 text-xs text-text-muted">
        {custom
          ? "Priced after a short call"
          : plan.setup
            ? `${formatCurrency(plan.setup)} one-time setup`
            : null}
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

      <Link
        href={consultantPlanContactHref(plan)}
        className={cn(
          "mt-8 block rounded-[10px] py-3.5 text-center text-[0.9rem] font-bold no-underline transition-all duration-200",
          plan.featured
            ? "btn-lime"
            : "border border-border-subtle text-text-body hover:border-brand-cyan hover:text-brand",
        )}
      >
        Talk to a consultant →
      </Link>
    </div>
  );
}

export function ConsultantPlanCards({
  plans,
}: {
  plans: readonly ConsultantPlan[];
}) {
  const [interval, setInterval] = useState<BillingInterval>("month");

  return (
    <div>
      <div className="mb-8">
        <IntervalToggle value={interval} onChange={setInterval} />
      </div>
      <div className="grid gap-5 lg:grid-cols-3">
        {plans.map((plan) => (
          <PlanCard key={plan.id} plan={plan} interval={interval} />
        ))}
      </div>
      <p className="mt-6 text-sm text-text-muted">
        These plans are set up with our team. Pick one and a consultant will
        confirm the scope, the setup fee and the start date with you before
        anything is charged.
      </p>
    </div>
  );
}
