"use client";

import { cn } from "@/lib/utils";

export type BillingInterval = "month" | "year";

export function IntervalToggle({
  value,
  onChange,
  yearlyNote = "2 months free",
}: {
  value: BillingInterval;
  onChange: (next: BillingInterval) => void;
  yearlyNote?: string;
}) {
  const options: Array<{ id: BillingInterval; label: string }> = [
    { id: "month", label: "Monthly" },
    { id: "year", label: "Yearly" },
  ];

  return (
    <div
      role="group"
      aria-label="Billing period"
      className="inline-flex items-center gap-1 rounded-full border border-border-subtle bg-surface-card p-1"
    >
      {options.map((option) => (
        <button
          key={option.id}
          type="button"
          aria-pressed={value === option.id}
          onClick={() => onChange(option.id)}
          className={cn(
            "rounded-full px-4 py-1.5 text-sm font-medium transition-colors",
            value === option.id
              ? "bg-accent-lime text-on-accent"
              : "text-text-muted hover:text-text-primary",
          )}
        >
          {option.label}
          {option.id === "year" ? (
            <span
              className={cn(
                "ml-2 text-xs",
                value === "year" ? "text-on-accent/80" : "text-brand",
              )}
            >
              {yearlyNote}
            </span>
          ) : null}
        </button>
      ))}
    </div>
  );
}
