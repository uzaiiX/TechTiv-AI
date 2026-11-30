import type { Metadata } from "next";
import { AdminFsdsManager } from "@/components/pages/admin/admin-fsds-manager";
import { AdminPageHeader } from "@/components/pages/admin/admin-page-header";
import { prisma } from "@/lib/prisma";

export const metadata: Metadata = {
  title: "FSDs",
  robots: { index: false, follow: false },
};

type PageProps = {
  searchParams: Promise<{
    leadId?: string;
  }>;
};

export default async function AdminFsdsPage({ searchParams }: PageProps) {
  const query = await searchParams;

  const [rows, leads] = await Promise.all([
    prisma.fsdDocument.findMany({
      orderBy: { issuedAt: "desc" },
      take: 100,
      select: {
        id: true,
        number: true,
        status: true,
        partyName: true,
        partyEmail: true,
        issuedAt: true,
        sentAt: true,
        signedPdfKey: true,
        fields: true,
      },
    }),
    prisma.lead.findMany({
      orderBy: { updatedAt: "desc" },
      take: 200,
      select: {
        id: true,
        name: true,
        email: true,
        company: true,
        interest: true,
        userId: true,
        metadata: true,
        analyses: {
          orderBy: { createdAt: "desc" },
          take: 1,
          select: {
            id: true,
            domain: true,
            status: true,
            proposal: { select: { id: true } },
          },
        },
      },
    }),
  ]);

  const projects = leads.map((lead) => {
    const meta =
      lead.metadata &&
      typeof lead.metadata === "object" &&
      !Array.isArray(lead.metadata)
        ? (lead.metadata as Record<string, unknown>)
        : {};
    const analysisFromMeta =
      typeof meta.analysisId === "string" ? meta.analysisId : null;
    const analysis = lead.analyses[0] ?? null;
    const analysisId = analysis?.id ?? analysisFromMeta;

    return {
      leadId: lead.id,
      email: lead.email,
      name: lead.name,
      company: lead.company,
      interest: lead.interest,
      analysisId,
      analysisDomain: analysis?.domain ?? null,
      analysisStatus: analysis?.status ?? null,
      hasBlueprint: Boolean(analysis?.proposal?.id),
      userId: lead.userId,
    };
  });

  return (
    <div className="space-y-6">
      <AdminPageHeader
        label="Work"
        title="Functional specifications"
        description="Select a registered client and their project, watch the live AI draft, then edit FR requirements, approve, send, and file the signed copy."
      />
      <AdminFsdsManager
        prefillLeadId={query.leadId ?? null}
        projects={projects}
        fsds={rows.map((row) => {
          const fields =
            row.fields && typeof row.fields === "object"
              ? (row.fields as Record<string, unknown>)
              : {};
          return {
            id: row.id,
            number: row.number,
            status: row.status,
            partyName: row.partyName,
            partyEmail: row.partyEmail,
            projectName:
              typeof fields.projectName === "string" ? fields.projectName : null,
            issuedAt: row.issuedAt.toISOString(),
            sentAt: row.sentAt?.toISOString() ?? null,
            signedPdfKey: row.signedPdfKey,
          };
        })}
      />
    </div>
  );
}
