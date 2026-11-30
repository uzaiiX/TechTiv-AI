import type { AgreementDocument } from "@/lib/generated/prisma/client";
import {
  defaultAgreementFields,
  defaultNdaFields,
  normalizeAgreementFields,
  normalizeNdaFields,
  type AgreementFields,
  type NdaFields,
} from "@/lib/agreements/types";
import { billingCompany } from "@/lib/billing/company";
import { nextDocumentNumber } from "@/lib/billing/document-numbers";
import { getConsultantPlan } from "@/lib/consultant-plans";
import { prisma } from "@/lib/prisma";

function appBaseUrl(): string {
  return (
    process.env.NEXT_PUBLIC_APP_URL?.trim() ||
    process.env.BETTER_AUTH_URL?.trim() ||
    "http://localhost:3000"
  ).replace(/\/$/, "");
}

export type CreateAgreementInput = {
  kind: "NDA" | "AGREEMENT";
  partyName: string;
  partyEmail: string;
  partyAddress?: string | null;
  userId?: string | null;
  leadId?: string | null;
  analysisId?: string | null;
  planId?: string | null;
  adminNotes?: string | null;
  fields?: Partial<NdaFields> | Partial<AgreementFields> | null;
};

export async function createAgreementDocument(input: CreateAgreementInput) {
  const email = input.partyEmail.trim().toLowerCase();
  const partyName = input.partyName.trim();
  if (!email || !partyName) {
    throw new Error("Client name and email are required");
  }

  const number = await nextDocumentNumber(
    input.kind === "NDA" ? "NDA" : "AGR",
  );

  let fields: NdaFields | AgreementFields;
  if (input.kind === "NDA") {
    fields = normalizeNdaFields({
      ...defaultNdaFields(),
      ...((input.fields as Partial<NdaFields> | null | undefined) ?? {}),
    });
  } else {
    const plan = input.planId ? getConsultantPlan(input.planId) : null;
    fields = normalizeAgreementFields({
      ...defaultAgreementFields(
        plan
          ? {
              planId: plan.id,
              planName: plan.name,
              features: [...plan.features],
              monthly: plan.monthly,
              setup: plan.setup,
            }
          : {
              planId: input.planId ?? null,
              planName:
                (input.fields as Partial<AgreementFields> | null)?.planName ??
                null,
            },
      ),
      ...(input.fields as Partial<AgreementFields> | null | undefined),
    });
  }

  return prisma.agreementDocument.create({
    data: {
      number,
      kind: input.kind,
      status: "DRAFT",
      email,
      partyName,
      partyEmail: email,
      partyAddress: input.partyAddress?.trim() || null,
      userId: input.userId || null,
      leadId: input.leadId || null,
      analysisId: input.analysisId || null,
      adminNotes: input.adminNotes?.trim() || null,
      fields,
    },
  });
}

export async function updateAgreementDraft(
  id: string,
  data: {
    partyName?: string;
    partyEmail?: string;
    partyAddress?: string | null;
    adminNotes?: string | null;
    fields?: Record<string, unknown>;
    leadId?: string | null;
    analysisId?: string | null;
    userId?: string | null;
  },
) {
  const existing = await prisma.agreementDocument.findUnique({ where: { id } });
  if (!existing) throw new Error("Document not found");
  if (existing.status !== "DRAFT") {
    throw new Error("Only draft documents can be edited");
  }

  const email = data.partyEmail?.trim().toLowerCase();
  return prisma.agreementDocument.update({
    where: { id },
    data: {
      partyName: data.partyName?.trim() || undefined,
      partyEmail: email || undefined,
      email: email || undefined,
      partyAddress:
        data.partyAddress === undefined
          ? undefined
          : data.partyAddress?.trim() || null,
      adminNotes:
        data.adminNotes === undefined
          ? undefined
          : data.adminNotes?.trim() || null,
      fields: data.fields
        ? existing.kind === "NDA"
          ? normalizeNdaFields({
              ...(existing.fields as object),
              ...data.fields,
            })
          : normalizeAgreementFields({
              ...(existing.fields as object),
              ...data.fields,
            })
        : undefined,
      leadId: data.leadId === undefined ? undefined : data.leadId,
      analysisId: data.analysisId === undefined ? undefined : data.analysisId,
      userId: data.userId === undefined ? undefined : data.userId,
    },
  });
}

export async function approveAgreementDocument(
  id: string,
  approvedBy: string,
) {
  const existing = await prisma.agreementDocument.findUnique({ where: { id } });
  if (!existing) throw new Error("Document not found");
  if (existing.status !== "DRAFT" && existing.status !== "APPROVED") {
    throw new Error("Only draft documents can be approved");
  }
  return prisma.agreementDocument.update({
    where: { id },
    data: {
      status: "APPROVED",
      approvedAt: new Date(),
      approvedBy,
    },
  });
}

export async function voidAgreementDocument(id: string) {
  const existing = await prisma.agreementDocument.findUnique({ where: { id } });
  if (!existing) throw new Error("Document not found");
  if (existing.status === "VOID") return existing;
  return prisma.agreementDocument.update({
    where: { id },
    data: { status: "VOID" },
  });
}

export async function markAgreementSent(id: string) {
  const existing = await prisma.agreementDocument.findUnique({ where: { id } });
  if (!existing) throw new Error("Document not found");
  if (existing.status !== "APPROVED" && existing.status !== "SENT") {
    throw new Error("Approve the document before sending");
  }
  return prisma.agreementDocument.update({
    where: { id },
    data: {
      status: "SENT",
      sentAt: existing.sentAt ?? new Date(),
    },
  });
}

export async function markAgreementSignedReceived(
  id: string,
  signedPdfKey: string,
) {
  const existing = await prisma.agreementDocument.findUnique({ where: { id } });
  if (!existing) throw new Error("Document not found");
  if (
    existing.status !== "SENT" &&
    existing.status !== "SIGNED_RECEIVED" &&
    existing.status !== "APPROVED"
  ) {
    throw new Error("Document must be sent before filing a signed copy");
  }
  return prisma.agreementDocument.update({
    where: { id },
    data: {
      status: "SIGNED_RECEIVED",
      signedPdfKey,
    },
  });
}

export function agreementDocumentToNdaPayload(doc: AgreementDocument) {
  const company = billingCompany();
  const fields = normalizeNdaFields(doc.fields);
  return {
    number: doc.number,
    status: doc.status,
    issuedAt: doc.issuedAt.toISOString(),
    effectiveDate: (doc.approvedAt ?? doc.issuedAt).toISOString(),
    partyName: doc.partyName,
    partyEmail: doc.partyEmail,
    partyAddress: doc.partyAddress,
    documentTitle: fields.documentTitle,
    sections: fields.sections,
    footerNote: fields.footerNote,
    portalUrl: `${appBaseUrl()}/dashboard/agreements`,
    company,
  };
}

export function agreementDocumentToAgreementPayload(doc: AgreementDocument) {
  const company = billingCompany();
  const fields = normalizeAgreementFields(doc.fields);
  return {
    number: doc.number,
    status: doc.status,
    issuedAt: doc.issuedAt.toISOString(),
    effectiveDate: (doc.approvedAt ?? doc.issuedAt).toISOString(),
    partyName: doc.partyName,
    partyEmail: doc.partyEmail,
    partyAddress: doc.partyAddress,
    documentTitle: fields.documentTitle,
    planName: fields.planName ?? null,
    sections: fields.sections,
    footerNote: fields.footerNote,
    portalUrl: `${appBaseUrl()}/dashboard/agreements`,
    company,
  };
}
