import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AdminAgreementDetail } from "@/components/pages/admin/admin-agreement-detail";
import { AdminPageHeader } from "@/components/pages/admin/admin-page-header";
import { prisma } from "@/lib/prisma";

export const metadata: Metadata = {
  title: "Agreement",
  robots: { index: false, follow: false },
};

type PageProps = {
  params: Promise<{ id: string }>;
};

export default async function AdminAgreementDetailPage({ params }: PageProps) {
  const { id } = await params;
  const doc = await prisma.agreementDocument.findUnique({ where: { id } });
  if (!doc) notFound();

  return (
    <div className="space-y-6">
      <AdminPageHeader
        label="Work"
        title={doc.number}
        description="Edit draft fields, preview the PDF, approve, send, then file the signed copy."
        action={
          <Link
            href="/admin/agreements"
            className="text-sm text-brand-cyan no-underline hover:underline"
          >
            Back to list
          </Link>
        }
      />
      <AdminAgreementDetail
        agreement={{
          id: doc.id,
          number: doc.number,
          kind: doc.kind,
          status: doc.status,
          partyName: doc.partyName,
          partyEmail: doc.partyEmail,
          partyAddress: doc.partyAddress,
          adminNotes: doc.adminNotes,
          fields: (doc.fields ?? {}) as Record<string, unknown>,
          signedPdfKey: doc.signedPdfKey,
        }}
      />
    </div>
  );
}
