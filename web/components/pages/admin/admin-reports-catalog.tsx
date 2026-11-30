import Link from "next/link";
import { REPORT_CATALOG } from "@/lib/admin/reports";
import { GlassPanel } from "@/components/ui/glass-panel";

export function AdminReportsCatalog() {
  return (
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
      {REPORT_CATALOG.map((report) => (
        <Link
          key={report.slug}
          href={`/admin/reports/${report.slug}`}
          className="no-underline"
        >
          <GlassPanel className="h-full p-5 transition-colors hover:border-brand-cyan/30 hover:bg-bg-secondary/40">
            <h2 className="font-display text-lg font-semibold text-text-primary">
              {report.title}
            </h2>
            <p className="mt-2 text-sm text-text-muted">{report.answers}</p>
            <p className="mt-3 text-xs text-brand-cyan">Open report →</p>
          </GlassPanel>
        </Link>
      ))}
    </div>
  );
}
