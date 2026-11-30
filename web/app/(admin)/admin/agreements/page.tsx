import type { Metadata } from "next";
import { AdminAgreementsManager } from "@/components/pages/admin/admin-agreements-manager";
import { AdminPageHeader } from "@/components/pages/admin/admin-page-header";
import { prisma } from "@/lib/prisma";

export const metadata: Metadata = {
  title: "Agreements",
  robots: { index: false, follow: false },
};

type PageProps = {
  searchParams: Promise<{
    leadId?: string;
    kind?: string;
  }>;
};

export default async function AdminAgreementsPage({ searchParams }: PageProps) {
  const query = await searchParams;

  const agreements = await prisma.agreementDocument.findMany({
    orderBy: { issuedAt: "desc" },
    take: 100,
    select: {
      id: true,
      number: true,
      kind: true,
      status: true,
      partyName: true,
      partyEmail: true,
      issuedAt: true,
      sentAt: true,
      signedPdfKey: true,
    },
  });

  let prefill:
    | {
        leadId?: string | null;
        userId?: string | null;
        analysisId?: string | null;
        partyName?: string | null;
        partyEmail?: string | null;
        partyAddress?: string | null;
        planId?: string | null;
      }
    | undefined;

  if (query.leadId) {
    const lead = await prisma.lead.findUnique({
      where: { id: query.leadId },
      select: {
        id: true,
        name: true,
        email: true,
        company: true,
        userId: true,
        metadata: true,
      },
    });
    if (lead) {
      const metadata =
        lead.metadata && typeof lead.metadata === "object" && !Array.isArray(lead.metadata)
          ? (lead.metadata as Record<string, unknown>)
          : {};
      const analysisId =
        typeof metadata.analysisId === "string" ? metadata.analysisId : null;
      const planId =
        typeof metadata.planId === "string"
          ? metadata.planId
          : typeof metadata.consultantPlanId === "string"
            ? metadata.consultantPlanId
            : null;
      prefill = {
        leadId: lead.id,
        userId: lead.userId,
        analysisId,
        partyName: lead.name,
        partyEmail: lead.email,
        partyAddress: lead.company,
        planId,
      };
    }
  }

  return (
    <div className="space-y-6">
      <AdminPageHeader
        label="Work"
        title="Agreements"
        description="Draft branded NDAs and services agreements, approve them, send to the client, and file the signed PDF when it comes back."
      />
      <AdminAgreementsManager
        prefill={prefill}
        agreements={agreements.map((row) => ({
          ...row,
          issuedAt: row.issuedAt.toISOString(),
          sentAt: row.sentAt?.toISOString() ?? null,
        }))}
      />
    </div>
  );
}
