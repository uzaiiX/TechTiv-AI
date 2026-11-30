"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";

/** Opens Stripe's billing portal: card, invoices, switch plan, cancel. */
export function ManagePlanButton({ label = "Manage billing" }: { label?: string }) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function open() {
    setPending(true);
    setError(null);
    try {
      const response = await fetch("/api/payments/portal", { method: "POST" });
      const body = (await response.json().catch(() => ({}))) as {
        url?: string;
        error?: string;
      };
      if (!response.ok || !body.url) {
        throw new Error(body.error ?? "Could not open billing");
      }
      window.location.assign(body.url);
    } catch (err) {
      setPending(false);
      setError(err instanceof Error ? err.message : "Could not open billing");
    }
  }

  return (
    <div className="flex flex-col items-end gap-1">
      <Button type="button" size="sm" variant="secondary" disabled={pending} onClick={() => void open()}>
        {pending ? "Opening…" : label}
      </Button>
      {error ? <p className="max-w-xs text-right text-xs text-accent-rose">{error}</p> : null}
    </div>
  );
}
