import { prisma } from "@/lib/prisma";
import {
  defaultDateRange,
  endOfDay,
  startOfDay,
  type ReportDefinition,
  type ReportFilters,
  type ReportResult,
} from "@/lib/admin/reports/types";

export async function runPipelineReport(
  filters: ReportFilters,
): Promise<ReportResult> {
  const range = {
    from: filters.from ? startOfDay(filters.from) : defaultDateRange().from,
    to: filters.to ? endOfDay(filters.to) : defaultDateRange().to,
  };

  const status = filters.status?.trim().toUpperCase() || undefined;
  const source = filters.source?.trim() || undefined;

  const leads = await prisma.lead.findMany({
    where: {
      createdAt: { gte: range.from, lte: range.to },
      ...(status ? { status: status as never } : {}),
      ...(source ? { source } : {}),
    },
    orderBy: { createdAt: "desc" },
    take: 2000,
    select: {
      id: true,
      name: true,
      email: true,
      company: true,
      status: true,
      implementationStatus: true,
      source: true,
      interest: true,
      createdAt: true,
      assignedAdmin: { select: { name: true, email: true } },
    },
  });

  const byStatus = new Map<string, number>();
  const byImpl = new Map<string, number>();
  for (const lead of leads) {
    byStatus.set(lead.status, (byStatus.get(lead.status) ?? 0) + 1);
    const impl = lead.implementationStatus ?? "none";
    byImpl.set(impl, (byImpl.get(impl) ?? 0) + 1);
  }

  const rows = leads.map((lead) => ({
    name: lead.name,
    email: lead.email,
    company: lead.company ?? "",
    status: lead.status,
    implementation: lead.implementationStatus ?? "",
    source: lead.source,
    interest: lead.interest ?? "",
    assignee: lead.assignedAdmin?.name || lead.assignedAdmin?.email || "",
    created: lead.createdAt.toISOString().slice(0, 10),
    link: `/admin/leads?lead=${lead.id}`,
  }));

  return {
    slug: "pipeline",
    title: "Sales pipeline",
    description: "Leads by status and implementation stage.",
    footnote: "Counts are leads created in the selected range.",
    columns: [
      { key: "name", label: "Name" },
      { key: "email", label: "Email" },
      { key: "company", label: "Company" },
      { key: "status", label: "Status" },
      { key: "implementation", label: "Implementation" },
      { key: "source", label: "Source" },
      { key: "assignee", label: "Assignee" },
      { key: "created", label: "Created" },
    ],
    summary: [
      { key: "total", label: "Leads", value: leads.length },
      { key: "new", label: "NEW", value: byStatus.get("NEW") ?? 0 },
      {
        key: "proposal",
        label: "PROPOSAL_SENT",
        value: byStatus.get("PROPOSAL_SENT") ?? 0,
      },
      { key: "won", label: "WON", value: byStatus.get("WON") ?? 0 },
      { key: "lost", label: "LOST", value: byStatus.get("LOST") ?? 0 },
      {
        key: "impl",
        label: "Build requested",
        value: byImpl.get("REQUESTED") ?? 0,
      },
    ],
    rows,
    generatedAt: new Date().toISOString(),
  };
}

export const pipelineReport: ReportDefinition = {
  slug: "pipeline",
  title: "Sales pipeline",
  description: "Leads by status and implementation stage.",
  answers: "Where are leads in the funnel, and which have build requests?",
  run: runPipelineReport,
};
