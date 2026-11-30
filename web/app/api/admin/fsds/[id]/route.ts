import { NextResponse } from "next/server";
import {
  approveFsdDocument,
  markFsdSent,
  updateFsdDraft,
  voidFsdDocument,
} from "@/lib/fsd/fsd";
import { billingCompany } from "@/lib/billing/company";
import { sendFsdDocumentEmail } from "@/lib/email/send";
import { requireAdminApi } from "@/lib/leads-api";
import { prisma } from "@/lib/prisma";

type RouteContext = { params: Promise<{ id: string }> };

function appBaseUrl(): string {
  return (
    process.env.NEXT_PUBLIC_APP_URL?.trim() ||
    process.env.BETTER_AUTH_URL?.trim() ||
    "http://localhost:3000"
  ).replace(/\/$/, "");
}

export async function GET(_request: Request, context: RouteContext) {
  const auth = await requireAdminApi();
  if ("error" in auth && auth.error) return auth.error;

  const { id } = await context.params;
  const doc = await prisma.fsdDocument.findUnique({
    where: { id },
    include: {
      lead: { select: { id: true, name: true, email: true, company: true } },
    },
  });
  if (!doc) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }
  return NextResponse.json({ fsd: doc });
}

export async function PATCH(request: Request, context: RouteContext) {
  const auth = await requireAdminApi();
  if ("error" in auth && auth.error) return auth.error;

  const { id } = await context.params;
  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  try {
    const doc = await updateFsdDraft(id, {
      partyName: typeof body.partyName === "string" ? body.partyName : undefined,
      partyEmail:
        typeof body.partyEmail === "string" ? body.partyEmail : undefined,
      partyAddress:
        body.partyAddress === null
          ? null
          : typeof body.partyAddress === "string"
            ? body.partyAddress
            : undefined,
      adminNotes:
        body.adminNotes === null
          ? null
          : typeof body.adminNotes === "string"
            ? body.adminNotes
            : undefined,
      fields:
        body.fields && typeof body.fields === "object"
          ? (body.fields as Record<string, unknown>)
          : undefined,
      leadId:
        body.leadId === null
          ? null
          : typeof body.leadId === "string"
            ? body.leadId
            : undefined,
      analysisId:
        body.analysisId === null
          ? null
          : typeof body.analysisId === "string"
            ? body.analysisId
            : undefined,
      userId:
        body.userId === null
          ? null
          : typeof body.userId === "string"
            ? body.userId
            : undefined,
    });
    return NextResponse.json({ fsd: doc });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not update";
    const status = message.includes("Only draft") ? 409 : 400;
    return NextResponse.json({ error: message }, { status });
  }
}

export async function POST(request: Request, context: RouteContext) {
  const auth = await requireAdminApi();
  if ("error" in auth && auth.error) return auth.error;

  const { id } = await context.params;
  let body: { action?: unknown };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const action = typeof body.action === "string" ? body.action : "";

  try {
    if (action === "approve") {
      const doc = await approveFsdDocument(id, auth.session.user.id);
      return NextResponse.json({ fsd: doc });
    }

    if (action === "void") {
      const doc = await voidFsdDocument(id);
      return NextResponse.json({ fsd: doc });
    }

    if (action === "send") {
      const doc = await markFsdSent(id);
      const company = billingCompany();
      try {
        await sendFsdDocumentEmail({
          to: doc.partyEmail,
          partyName: doc.partyName,
          documentNumber: doc.number,
          kindLabel: "Functional specification",
          portalUrl: `${appBaseUrl()}/dashboard/fsds`,
          supportEmail: company.email,
          portalCtaLabel: "Open specifications",
        });
      } catch (error) {
        console.error("[admin/fsds] send email failed:", error);
      }
      return NextResponse.json({ fsd: doc });
    }

    return NextResponse.json(
      { error: "action must be approve, send, or void" },
      { status: 400 },
    );
  } catch (error) {
    const message = error instanceof Error ? error.message : "Action failed";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
