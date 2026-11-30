import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AdminFsdDetail } from "@/components/pages/admin/admin-fsd-detail";
import { AdminPageHeader } from "@/components/pages/admin/admin-page-header";
import { prisma } from "@/lib/prisma";

export const metadata: Metadata = {
  title: "FSD",
  robots: { index: false, follow: false },
};

type PageProps = {
  params: Promise<{ id: string }>;
};

export default async function AdminFsdDetailPage({ params }: PageProps) {
  const { id } = await params;
  const doc = await prisma.fsdDocument.findUnique({ where: { id } });
  if (!doc) notFound();

  return (
    <div className="space-y-6">
      <AdminPageHeader
        label="Work"
        title={doc.number}
        description="Edit draft requirements, preview the PDF, approve, send, then file the signed copy."
        action={
          <Link
            href="/admin/fsds"
            className="text-sm text-brand-cyan no-underline hover:underline"
          >
            Back to list
          </Link>
        }
      />
      <AdminFsdDetail
        fsd={{
          id: doc.id,
          number: doc.number,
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
