import type { Metadata } from "next";
import Link from "next/link";
import { AdminPageHeader } from "@/components/pages/admin/admin-page-header";
import { AdminReportsCatalog } from "@/components/pages/admin/admin-reports-catalog";

export const metadata: Metadata = {
  title: "Reports",
  robots: { index: false, follow: false },
};

export default function AdminReportsPage() {
  return (
    <div className="space-y-6">
      <AdminPageHeader
        label="Insights"
        title="Reports"
        description="Filtered Postgres reports with totals and CSV / Excel / print export — revenue, invoices, subscribers, credits, blueprints, documents, and pipeline."
        action={
          <Link
            href="/admin/analytics"
            className="text-sm text-brand-cyan no-underline hover:underline"
          >
            Analytics overview
          </Link>
        }
      />
      <AdminReportsCatalog />
    </div>
  );
}
