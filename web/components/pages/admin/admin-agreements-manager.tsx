"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { GlassPanel } from "@/components/ui/glass-panel";
import { automationPlans, agentPlans } from "@/lib/consultant-plans";

export type AdminAgreementRow = {
  id: string;
  number: string;
  kind: string;
  status: string;
  partyName: string;
  partyEmail: string;
  issuedAt: string;
  sentAt: string | null;
  signedPdfKey: string | null;
};

type Props = {
  agreements: AdminAgreementRow[];
  prefill?: {
    leadId?: string | null;
    userId?: string | null;
    analysisId?: string | null;
    partyName?: string | null;
    partyEmail?: string | null;
    partyAddress?: string | null;
    planId?: string | null;
  };
};

const STATUS_LABEL: Record<string, string> = {
  DRAFT: "Draft",
  APPROVED: "Approved",
  SENT: "Sent",
  SIGNED_RECEIVED: "Signed received",
  VOID: "Void",
};

export function AdminAgreementsManager({ agreements, prefill }: Props) {
  const router = useRouter();
  const [kind, setKind] = useState<"NDA" | "AGREEMENT">("NDA");
  const [partyName, setPartyName] = useState(prefill?.partyName ?? "");
  const [partyEmail, setPartyEmail] = useState(prefill?.partyEmail ?? "");
  const [partyAddress, setPartyAddress] = useState(prefill?.partyAddress ?? "");
  const [planId, setPlanId] = useState(prefill?.planId ?? "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const planOptions = useMemo(
    () => [...automationPlans, ...agentPlans],
    [],
  );

  async function createDocument() {
    setSaving(true);
    setError(null);
    try {
      const response = await fetch("/api/admin/agreements", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          kind,
          partyName,
          partyEmail,
          partyAddress: partyAddress || null,
          leadId: prefill?.leadId || null,
          userId: prefill?.userId || null,
          analysisId: prefill?.analysisId || null,
          planId: kind === "AGREEMENT" && planId ? planId : null,
        }),
      });
      const body = (await response.json()) as {
        agreement?: { id: string };
        error?: string;
      };
      if (!response.ok || !body.agreement) {
        throw new Error(body.error ?? "Could not create document");
      }
      router.push(`/admin/agreements/${body.agreement.id}`);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not create");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-6">
      <GlassPanel className="space-y-4 p-6">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-text-muted">
            New document
          </p>
          <p className="mt-1 text-sm text-text-muted">
            Create a draft NDA or services agreement, edit the wording fields,
            approve, then send. The client signs offline and returns the PDF.
          </p>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <label className="text-sm text-text-muted">
            Type
            <select
              className="mt-1 w-full rounded-xl border border-border-subtle bg-bg-secondary px-3 py-2 text-text-primary"
              value={kind}
              onChange={(e) => setKind(e.target.value as "NDA" | "AGREEMENT")}
            >
              <option value="NDA">NDA</option>
              <option value="AGREEMENT">Services agreement</option>
            </select>
          </label>
          {kind === "AGREEMENT" ? (
            <label className="text-sm text-text-muted">
              Consultant plan (optional)
              <select
                className="mt-1 w-full rounded-xl border border-border-subtle bg-bg-secondary px-3 py-2 text-text-primary"
                value={planId}
                onChange={(e) => setPlanId(e.target.value)}
              >
                <option value="">Custom / none</option>
                {planOptions.map((plan) => (
                  <option key={plan.id} value={plan.id}>
                    {plan.track} · {plan.name}
                  </option>
                ))}
              </select>
            </label>
          ) : (
            <div />
          )}
          <label className="text-sm text-text-muted">
            Client name
            <input
              className="mt-1 w-full rounded-xl border border-border-subtle bg-bg-secondary px-3 py-2 text-text-primary"
              value={partyName}
              onChange={(e) => setPartyName(e.target.value)}
            />
          </label>
          <label className="text-sm text-text-muted">
            Client email
            <input
              className="mt-1 w-full rounded-xl border border-border-subtle bg-bg-secondary px-3 py-2 text-text-primary"
              value={partyEmail}
              onChange={(e) => setPartyEmail(e.target.value)}
            />
          </label>
          <label className="text-sm text-text-muted sm:col-span-2">
            Client address (optional)
            <input
              className="mt-1 w-full rounded-xl border border-border-subtle bg-bg-secondary px-3 py-2 text-text-primary"
              value={partyAddress}
              onChange={(e) => setPartyAddress(e.target.value)}
            />
          </label>
        </div>

        {error ? <p className="text-sm text-destructive">{error}</p> : null}

        <Button
          type="button"
          size="sm"
          disabled={saving || !partyName.trim() || !partyEmail.trim()}
          onClick={() => void createDocument()}
        >
          {saving ? "Creating…" : "Create draft"}
        </Button>
      </GlassPanel>

      <div>
        <h2 className="font-display text-lg font-semibold text-text-primary">
          All agreements
        </h2>
        <GlassPanel className="mt-3 overflow-x-auto p-0">
          <table className="w-full min-w-[720px] text-left text-sm">
            <thead className="border-b border-border-subtle text-text-muted">
              <tr>
                <th className="px-4 py-3 font-medium">Number</th>
                <th className="px-4 py-3 font-medium">Type</th>
                <th className="px-4 py-3 font-medium">Client</th>
                <th className="px-4 py-3 font-medium">Status</th>
                <th className="px-4 py-3 font-medium">Issued</th>
              </tr>
            </thead>
            <tbody>
              {agreements.length === 0 ? (
                <tr>
                  <td className="px-4 py-6 text-text-muted" colSpan={5}>
                    No agreements yet.
                  </td>
                </tr>
              ) : (
                agreements.map((row) => (
                  <tr
                    key={row.id}
                    className="border-b border-border-subtle/70 last:border-0"
                  >
                    <td className="px-4 py-3">
                      <Link
                        href={`/admin/agreements/${row.id}`}
                        className="font-medium text-text-primary no-underline hover:text-brand-cyan"
                      >
                        {row.number}
                      </Link>
                    </td>
                    <td className="px-4 py-3 text-text-muted">
                      {row.kind === "NDA" ? "NDA" : "Agreement"}
                    </td>
                    <td className="px-4 py-3 text-text-primary">
                      {row.partyName}
                      <div className="text-xs text-text-muted">{row.partyEmail}</div>
                    </td>
                    <td className="px-4 py-3 text-text-primary">
                      {STATUS_LABEL[row.status] ?? row.status}
                    </td>
                    <td className="px-4 py-3 text-text-muted">
                      {new Date(row.issuedAt).toLocaleDateString("en-US")}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </GlassPanel>
      </div>
    </div>
  );
}
