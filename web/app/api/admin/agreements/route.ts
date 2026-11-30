import { NextResponse } from "next/server";
import { createAgreementDocument } from "@/lib/agreements/agreements";
import { requireAdminApi } from "@/lib/leads-api";
import { prisma } from "@/lib/prisma";

export async function GET() {
  const auth = await requireAdminApi();
  if ("error" in auth && auth.error) return auth.error;

  const rows = await prisma.agreementDocument.findMany({
    orderBy: { issuedAt: "desc" },
    take: 100,
    select: {
      id: true,
      number: true,
      kind: true,
      status: true,
      partyName: true,
      partyEmail: true,
      email: true,
      sentAt: true,
      issuedAt: true,
      signedPdfKey: true,
      leadId: true,
    },
  });

  return NextResponse.json({ agreements: rows });
}

export async function POST(request: Request) {
  const auth = await requireAdminApi();
  if ("error" in auth && auth.error) return auth.error;

  let body: {
    kind?: unknown;
    partyName?: unknown;
    partyEmail?: unknown;
    partyAddress?: unknown;
    leadId?: unknown;
    analysisId?: unknown;
    userId?: unknown;
    planId?: unknown;
    adminNotes?: unknown;
  };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const kind = body.kind === "AGREEMENT" ? "AGREEMENT" : body.kind === "NDA" ? "NDA" : null;
  if (!kind) {
    return NextResponse.json({ error: "kind must be NDA or AGREEMENT" }, { status: 400 });
  }

  try {
    const doc = await createAgreementDocument({
      kind,
      partyName: typeof body.partyName === "string" ? body.partyName : "",
      partyEmail: typeof body.partyEmail === "string" ? body.partyEmail : "",
      partyAddress:
        typeof body.partyAddress === "string" ? body.partyAddress : null,
      leadId: typeof body.leadId === "string" ? body.leadId : null,
      analysisId: typeof body.analysisId === "string" ? body.analysisId : null,
      userId: typeof body.userId === "string" ? body.userId : null,
      planId: typeof body.planId === "string" ? body.planId : null,
      adminNotes: typeof body.adminNotes === "string" ? body.adminNotes : null,
    });
    return NextResponse.json({ agreement: doc });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not create";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
