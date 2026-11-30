export type ReportSlug =
  | "revenue"
  | "invoices"
  | "subscribers"
  | "subscriber-packages"
  | "credits"
  | "blueprints"
  | "documents"
  | "pipeline";

export type ReportFilters = {
  from?: Date | null;
  to?: Date | null;
  status?: string | null;
  plan?: string | null;
  source?: string | null;
  kind?: string | null;
  currency?: string | null;
};

export type ReportColumn = {
  key: string;
  label: string;
};

export type ReportSummaryItem = {
  key: string;
  label: string;
  value: string | number;
};

export type ReportRow = Record<string, string | number | null | undefined>;

export type ReportResult = {
  slug: ReportSlug;
  title: string;
  description: string;
  footnote?: string;
  columns: ReportColumn[];
  summary: ReportSummaryItem[];
  rows: ReportRow[];
  generatedAt: string;
};

export type ReportDefinition = {
  slug: ReportSlug;
  title: string;
  description: string;
  /** Answers… one-liner for the catalog card */
  answers: string;
  run: (filters: ReportFilters) => Promise<ReportResult>;
};

export function parseDateParam(value: string | null | undefined): Date | null {
  if (!value?.trim()) return null;
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? null : d;
}

export function endOfDay(date: Date): Date {
  const d = new Date(date);
  d.setHours(23, 59, 59, 999);
  return d;
}

export function startOfDay(date: Date): Date {
  const d = new Date(date);
  d.setHours(0, 0, 0, 0);
  return d;
}

/** Default: first day of current month → today. */
export function defaultDateRange(): { from: Date; to: Date } {
  const to = endOfDay(new Date());
  const from = startOfDay(new Date(to.getFullYear(), to.getMonth(), 1));
  return { from, to };
}

export function centsToUsd(cents: number): number {
  return Math.round(cents) / 100;
}

export function formatUsd(cents: number): string {
  return `$${(cents / 100).toFixed(2)}`;
}

export function monthKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  return `${y}-${m}`;
}
