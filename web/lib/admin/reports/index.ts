import { blueprintsReport } from "@/lib/admin/reports/blueprints";
import { creditsReport } from "@/lib/admin/reports/credits";
import { documentsReport } from "@/lib/admin/reports/documents";
import { invoicesReport } from "@/lib/admin/reports/invoices";
import { pipelineReport } from "@/lib/admin/reports/pipeline";
import { revenueReport } from "@/lib/admin/reports/revenue";
import { subscriberPackagesReport } from "@/lib/admin/reports/subscriber-packages";
import { subscribersReport } from "@/lib/admin/reports/subscribers";
import type {
  ReportDefinition,
  ReportFilters,
  ReportSlug,
} from "@/lib/admin/reports/types";
import {
  defaultDateRange,
  endOfDay,
  parseDateParam,
  startOfDay,
} from "@/lib/admin/reports/types";

export const REPORT_CATALOG: ReportDefinition[] = [
  revenueReport,
  invoicesReport,
  subscribersReport,
  subscriberPackagesReport,
  creditsReport,
  blueprintsReport,
  documentsReport,
  pipelineReport,
];

const bySlug = new Map(
  REPORT_CATALOG.map((report) => [report.slug, report] as const),
);

export function getReportDefinition(
  slug: string,
): ReportDefinition | undefined {
  return bySlug.get(slug as ReportSlug);
}

export function isReportSlug(value: string): value is ReportSlug {
  return bySlug.has(value as ReportSlug);
}

export function filtersFromSearchParams(
  params: URLSearchParams | Record<string, string | string[] | undefined>,
): ReportFilters {
  const get = (key: string): string | null => {
    if (params instanceof URLSearchParams) {
      return params.get(key);
    }
    const raw = params[key];
    if (Array.isArray(raw)) return raw[0] ?? null;
    return raw ?? null;
  };

  const fromRaw = parseDateParam(get("from"));
  const toRaw = parseDateParam(get("to"));
  const defaults = defaultDateRange();

  return {
    from: fromRaw ? startOfDay(fromRaw) : defaults.from,
    to: toRaw ? endOfDay(toRaw) : defaults.to,
    status: get("status"),
    plan: get("plan"),
    source: get("source"),
    kind: get("kind"),
    currency: get("currency"),
  };
}

export async function runReport(
  slug: string,
  filters: ReportFilters,
) {
  const def = getReportDefinition(slug);
  if (!def) throw new Error(`Unknown report: ${slug}`);
  return def.run(filters);
}

export type { ReportDefinition, ReportFilters, ReportSlug };
