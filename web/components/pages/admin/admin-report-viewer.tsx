"use client";

import { useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Download, FileSpreadsheet, FileText } from "lucide-react";
import type { ReportResult } from "@/lib/admin/reports/types";
import { Button } from "@/components/ui/button";
import { GlassPanel } from "@/components/ui/glass-panel";

type Props = {
  slug: string;
  initial: ReportResult;
  initialFrom: string;
  initialTo: string;
  initialStatus?: string;
  initialPlan?: string;
  initialSource?: string;
  initialKind?: string;
};

function toInputDate(isoDate: string): string {
  return isoDate.slice(0, 10);
}

export function AdminReportViewer({
  slug,
  initial,
  initialFrom,
  initialTo,
  initialStatus = "",
  initialPlan = "",
  initialSource = "",
  initialKind = "",
}: Props) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [from, setFrom] = useState(toInputDate(initialFrom));
  const [to, setTo] = useState(toInputDate(initialTo));
  const [status, setStatus] = useState(initialStatus);
  const [plan, setPlan] = useState(initialPlan);
  const [source, setSource] = useState(initialSource);
  const [kind, setKind] = useState(initialKind);

  const query = useMemo(() => {
    const params = new URLSearchParams();
    if (from) params.set("from", from);
    if (to) params.set("to", to);
    if (status) params.set("status", status);
    if (plan) params.set("plan", plan);
    if (source) params.set("source", source);
    if (kind) params.set("kind", kind);
    return params.toString();
  }, [from, to, status, plan, source, kind]);

  function applyFilters() {
    startTransition(() => {
      router.push(`/admin/reports/${slug}?${query}`);
      router.refresh();
    });
  }

  const exportHref = (format: "csv" | "xlsx" | "pdf") =>
    `/api/admin/reports/${slug}?${query}&format=${format}`;

  const showStatus =
    slug === "invoices" ||
    slug === "subscribers" ||
    slug === "blueprints" ||
    slug === "documents" ||
    slug === "pipeline";
  const showPlan = slug === "subscribers" || slug === "subscriber-packages";
  const showSource = slug === "pipeline";
  const showKind = slug === "documents";
  const showDates = slug !== "subscribers";

  return (
    <div className="space-y-6 print:space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        <Link
          href="/admin/reports"
          className="text-sm text-brand-cyan no-underline hover:underline"
        >
          ← All reports
        </Link>
        <div className="flex flex-wrap gap-2">
          <a
            href={exportHref("csv")}
            className="inline-flex h-9 items-center justify-center rounded-xl border border-glass-border bg-bg-secondary/60 px-4 text-sm font-medium text-text-primary no-underline hover:border-accent-cyan/30 hover:bg-bg-secondary"
          >
            <Download className="mr-1.5 h-3.5 w-3.5" />
            CSV
          </a>
          <a
            href={exportHref("xlsx")}
            className="inline-flex h-9 items-center justify-center rounded-xl border border-glass-border bg-bg-secondary/60 px-4 text-sm font-medium text-text-primary no-underline hover:border-accent-cyan/30 hover:bg-bg-secondary"
          >
            <FileSpreadsheet className="mr-1.5 h-3.5 w-3.5" />
            Excel
          </a>
          <a
            href={exportHref("pdf")}
            className="inline-flex h-9 items-center justify-center rounded-xl border border-accent-cyan/40 bg-transparent px-4 text-sm font-medium text-accent-cyan no-underline hover:bg-accent-cyan/10"
          >
            <FileText className="mr-1.5 h-3.5 w-3.5" />
            PDF
          </a>
        </div>
      </div>

      <GlassPanel className="space-y-4 p-5 print:border-0 print:bg-transparent print:p-0 print:shadow-none">
        <div className="print:hidden">
          <div
            className={`grid gap-3 ${showDates ? "sm:grid-cols-2 lg:grid-cols-4" : "sm:grid-cols-2"}`}
          >
            {showDates ? (
              <>
                <label className="block text-sm">
                  <span className="text-text-muted">From</span>
                  <input
                    type="date"
                    className="mt-1 w-full rounded-xl border border-border-subtle bg-bg-secondary px-3 py-2 text-sm text-text-primary"
                    value={from}
                    onChange={(e) => setFrom(e.target.value)}
                  />
                </label>
                <label className="block text-sm">
                  <span className="text-text-muted">To</span>
                  <input
                    type="date"
                    className="mt-1 w-full rounded-xl border border-border-subtle bg-bg-secondary px-3 py-2 text-sm text-text-primary"
                    value={to}
                    onChange={(e) => setTo(e.target.value)}
                  />
                </label>
              </>
            ) : null}
            {showStatus ? (
              <label className="block text-sm">
                <span className="text-text-muted">Status</span>
                <input
                  className="mt-1 w-full rounded-xl border border-border-subtle bg-bg-secondary px-3 py-2 text-sm text-text-primary"
                  placeholder="Optional"
                  value={status}
                  onChange={(e) => setStatus(e.target.value)}
                />
              </label>
            ) : null}
            {showPlan ? (
              <label className="block text-sm">
                <span className="text-text-muted">Plan</span>
                <input
                  className="mt-1 w-full rounded-xl border border-border-subtle bg-bg-secondary px-3 py-2 text-sm text-text-primary"
                  placeholder="solo / pro / agency"
                  value={plan}
                  onChange={(e) => setPlan(e.target.value)}
                />
              </label>
            ) : null}
            {showSource ? (
              <label className="block text-sm">
                <span className="text-text-muted">Source</span>
                <input
                  className="mt-1 w-full rounded-xl border border-border-subtle bg-bg-secondary px-3 py-2 text-sm text-text-primary"
                  placeholder="e.g. service_request"
                  value={source}
                  onChange={(e) => setSource(e.target.value)}
                />
              </label>
            ) : null}
            {showKind ? (
              <label className="block text-sm">
                <span className="text-text-muted">Kind</span>
                <input
                  className="mt-1 w-full rounded-xl border border-border-subtle bg-bg-secondary px-3 py-2 text-sm text-text-primary"
                  placeholder="NDA / AGREEMENT / FSD"
                  value={kind}
                  onChange={(e) => setKind(e.target.value)}
                />
              </label>
            ) : null}
          </div>
          <Button
            type="button"
            size="sm"
            className="mt-3"
            disabled={pending}
            onClick={applyFilters}
          >
            {pending ? "Updating…" : "Apply filters"}
          </Button>
        </div>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {initial.summary.map((item) => (
            <div
              key={item.key}
              className="rounded-xl border border-border-subtle bg-bg-secondary/40 px-4 py-3"
            >
              <p className="text-xs uppercase tracking-wide text-text-muted">
                {item.label}
              </p>
              <p className="mt-1 font-display text-xl font-semibold text-text-primary">
                {item.value}
              </p>
            </div>
          ))}
        </div>

        {initial.footnote ? (
          <p className="text-xs text-text-muted">{initial.footnote}</p>
        ) : null}
      </GlassPanel>

      <GlassPanel className="overflow-hidden p-0 print:border-0 print:shadow-none">
        <div className="overflow-x-auto">
          <table className="min-w-full text-left text-sm">
            <thead className="border-b border-border-subtle bg-bg-secondary/50">
              <tr>
                {initial.columns.map((col) => (
                  <th
                    key={col.key}
                    className="px-4 py-3 font-medium text-text-muted"
                  >
                    {col.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-border-subtle">
              {initial.rows.length === 0 ? (
                <tr>
                  <td
                    colSpan={initial.columns.length}
                    className="px-4 py-8 text-text-muted"
                  >
                    No rows for this filter set.
                  </td>
                </tr>
              ) : (
                initial.rows.map((row, index) => (
                  <tr key={index} className="hover:bg-bg-secondary/30">
                    {initial.columns.map((col) => {
                      const value = row[col.key];
                      const link =
                        typeof row.link === "string" ? row.link : null;
                      const isFirst = col.key === initial.columns[0]?.key;
                      return (
                        <td
                          key={col.key}
                          className="px-4 py-2.5 text-text-primary"
                        >
                          {isFirst && link ? (
                            <Link
                              href={link}
                              className="text-brand-cyan no-underline hover:underline print:text-inherit print:no-underline"
                            >
                              {value == null || value === "" ? "—" : String(value)}
                            </Link>
                          ) : value == null || value === "" ? (
                            "—"
                          ) : (
                            String(value)
                          )}
                        </td>
                      );
                    })}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        <p className="border-t border-border-subtle px-4 py-2 text-xs text-text-muted print:block">
          Generated {new Date(initial.generatedAt).toLocaleString()} ·{" "}
          {initial.rows.length} rows
        </p>
      </GlassPanel>

    </div>
  );
}
