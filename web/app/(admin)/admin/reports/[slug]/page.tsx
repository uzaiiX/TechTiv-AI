import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { AdminPageHeader } from "@/components/pages/admin/admin-page-header";
import { AdminReportViewer } from "@/components/pages/admin/admin-report-viewer";
import {
  filtersFromSearchParams,
  getReportDefinition,
  isReportSlug,
  runReport,
} from "@/lib/admin/reports";

type PageProps = {
  params: Promise<{ slug: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export async function generateMetadata({
  params,
}: PageProps): Promise<Metadata> {
  const { slug } = await params;
  const def = getReportDefinition(slug);
  return {
    title: def?.title ?? "Report",
    robots: { index: false, follow: false },
  };
}

export default async function AdminReportPage({
  params,
  searchParams,
}: PageProps) {
  const { slug } = await params;
  if (!isReportSlug(slug)) notFound();

  const query = await searchParams;
  const filters = filtersFromSearchParams(query);
  const def = getReportDefinition(slug)!;
  const report = await runReport(slug, filters);

  const fromIso = (filters.from ?? new Date()).toISOString();
  const toIso = (filters.to ?? new Date()).toISOString();
  const pick = (key: string) => {
    const raw = query[key];
    return Array.isArray(raw) ? (raw[0] ?? "") : (raw ?? "");
  };

  return (
    <div className="space-y-6">
      <AdminPageHeader
        label="Insights"
        title={def.title}
        description={def.description}
      />
      <AdminReportViewer
        slug={slug}
        initial={report}
        initialFrom={fromIso}
        initialTo={toIso}
        initialStatus={pick("status")}
        initialPlan={pick("plan")}
        initialSource={pick("source")}
        initialKind={pick("kind")}
      />
    </div>
  );
}
