import { after, NextResponse } from "next/server";
import { createFsdDocument, runFsdAiDraft } from "@/lib/fsd/fsd";
import { requireAdminApi } from "@/lib/leads-api";
import { prisma } from "@/lib/prisma";

export async function GET() {
  const auth = await requireAdminApi();
  if ("error" in auth && auth.error) return auth.error;

  const rows = await prisma.fsdDocument.findMany({
    orderBy: { issuedAt: "desc" },
    take: 100,
    select: {
      id: true,
      number: true,
      status: true,
      partyName: true,
      partyEmail: true,
      email: true,
      sentAt: true,
      issuedAt: true,
      signedPdfKey: true,
      leadId: true,
      analysisId: true,
      fields: true,
    },
  });

  const fsds = rows.map((row) => {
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
      email: row.email,
      sentAt: row.sentAt,
      issuedAt: row.issuedAt,
      signedPdfKey: row.signedPdfKey,
      leadId: row.leadId,
      analysisId: row.analysisId,
      projectName:
        typeof fields.projectName === "string" ? fields.projectName : null,
    };
  });

  return NextResponse.json({ fsds });
}

export async function POST(request: Request) {
  const auth = await requireAdminApi();
  if ("error" in auth && auth.error) return auth.error;

  let body: {
    leadId?: unknown;
    analysisId?: unknown;
    adminNotes?: unknown;
  };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const leadId = typeof body.leadId === "string" ? body.leadId.trim() : "";
  if (!leadId) {
    return NextResponse.json(
      { error: "Select a client project before drafting" },
      { status: 400 },
    );
  }

  try {
    const lead = await prisma.lead.findUnique({
      where: { id: leadId },
      select: {
        id: true,
        name: true,
        email: true,
        company: true,
        userId: true,
        metadata: true,
      },
    });
    if (!lead) {
      return NextResponse.json(
        { error: "That client project was not found" },
        { status: 404 },
      );
    }

    const meta =
      lead.metadata && typeof lead.metadata === "object"
        ? (lead.metadata as Record<string, unknown>)
        : {};
    let analysisId =
      typeof body.analysisId === "string" ? body.analysisId : null;
    if (!analysisId && typeof meta.analysisId === "string") {
      analysisId = meta.analysisId;
    }

    const doc = await createFsdDocument({
      partyName: lead.name || lead.company || lead.email,
      partyEmail: lead.email,
      partyAddress: lead.company || null,
      leadId: lead.id,
      analysisId,
      userId: lead.userId,
      adminNotes: typeof body.adminNotes === "string" ? body.adminNotes : null,
      deferAiDraft: true,
    });

    after(() => {
      void runFsdAiDraft(doc.id);
    });

    return NextResponse.json({ fsd: doc, drafting: true });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not create";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
