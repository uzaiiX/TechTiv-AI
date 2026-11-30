import type { Metadata } from "next";
import { Button } from "@/components/ui/button";
import { GlassPanel } from "@/components/ui/glass-panel";
import { billingCompany } from "@/lib/billing/company";
import { formatDateTime } from "@/lib/format-display";
import { prisma } from "@/lib/prisma";
import { requireUserSession } from "@/lib/session";

export const metadata: Metadata = {
  title: "Specifications",
  robots: { index: false, follow: false },
};

const STATUS_LABEL: Record<string, string> = {
  SENT: "Ready to review",
  SIGNED_RECEIVED: "Signed copy on file",
};

export default async function UserFsdsPage() {
  const session = await requireUserSession();
  const email = session.user.email.trim().toLowerCase();
  const company = billingCompany();

  const documents = await prisma.fsdDocument.findMany({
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
        <p className="s-label">— Specifications</p>
        <h1 className="mt-2 font-display text-3xl font-semibold text-text-primary">
          Functional specifications
        </h1>
        <p className="mt-2 max-w-xl text-sm text-text-muted">
          Download your FSD, review the numbered requirements, sign offline, and
          return the signed PDF to {company.email}.
        </p>
      </div>

      {documents.length === 0 ? (
        <GlassPanel className="p-6">
          <p className="text-sm text-text-muted">
            No functional specifications have been sent to this account yet.
          </p>
        </GlassPanel>
      ) : (
        <ul className="space-y-3">
          {documents.map((doc) => {
            const fields =
              doc.fields && typeof doc.fields === "object"
                ? (doc.fields as Record<string, unknown>)
                : {};
            const projectName =
              typeof fields.projectName === "string" ? fields.projectName : null;
            return (
              <li key={doc.id}>
                <GlassPanel className="flex flex-wrap items-center justify-between gap-3 p-4">
                  <div>
                    <p className="font-medium text-text-primary">
                      {doc.number}
                      {projectName ? ` · ${projectName}` : ""}
                    </p>
                    <p className="mt-1 text-sm text-text-muted">
                      {STATUS_LABEL[doc.status] ?? doc.status}
                      {" · "}
                      {formatDateTime(doc.sentAt ?? doc.issuedAt)}
                    </p>
                  </div>
                  <Button
                    href={`/api/fsds/${doc.id}/pdf`}
                    size="sm"
                    variant="outline"
                  >
                    Download PDF
                  </Button>
                </GlassPanel>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
