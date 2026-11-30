import type { Metadata } from "next";
import { Button } from "@/components/ui/button";
import { GlassPanel } from "@/components/ui/glass-panel";
import { billingCompany } from "@/lib/billing/company";
import { formatDateTime } from "@/lib/format-display";
import { prisma } from "@/lib/prisma";
import { requireUserSession } from "@/lib/session";

export const metadata: Metadata = {
  title: "Agreements",
  robots: { index: false, follow: false },
};

const STATUS_LABEL: Record<string, string> = {
  SENT: "Ready to sign",
  SIGNED_RECEIVED: "Signed copy on file",
};

export default async function UserAgreementsPage() {
  const session = await requireUserSession();
  const email = session.user.email.trim().toLowerCase();
  const company = billingCompany();

  const documents = await prisma.agreementDocument.findMany({
    where: {
      email,
      status: { in: ["SENT", "SIGNED_RECEIVED"] },
    },
    orderBy: { issuedAt: "desc" },
    take: 50,
  });

  return (
    <div className="space-y-6">
      <div>
        <p className="s-label">— Agreements</p>
        <h1 className="mt-2 font-display text-3xl font-semibold text-text-primary">
          Agreements
        </h1>
        <p className="mt-2 max-w-xl text-sm text-text-muted">
          Download your NDA or services agreement, sign it offline, and return
          the signed PDF to {company.email}.
        </p>
      </div>

      {documents.length === 0 ? (
        <GlassPanel className="p-6">
          <p className="text-sm text-text-muted">
            No agreements have been sent to this account yet.
          </p>
        </GlassPanel>
      ) : (
        <ul className="space-y-3">
          {documents.map((doc) => (
            <li key={doc.id}>
              <GlassPanel className="flex flex-wrap items-center justify-between gap-3 p-4">
                <div>
                  <p className="font-medium text-text-primary">
                    {doc.number}
                    {" · "}
                    {doc.kind === "NDA" ? "NDA" : "Services agreement"}
                  </p>
                  <p className="mt-1 text-sm text-text-muted">
                    {STATUS_LABEL[doc.status] ?? doc.status}
                    {" · "}
                    {formatDateTime(doc.sentAt ?? doc.issuedAt)}
                  </p>
                </div>
                <Button
                  href={`/api/agreements/${doc.id}/pdf`}
                  size="sm"
                  variant="outline"
                >
                  Download PDF
                </Button>
              </GlassPanel>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
