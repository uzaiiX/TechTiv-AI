import type { FsdDocument, Prisma } from "@/lib/generated/prisma/client";
import { billingCompany } from "@/lib/billing/company";
import { nextDocumentNumber } from "@/lib/billing/document-numbers";
import { draftFsdFields, fallbackFsdFields } from "@/lib/fsd/ai-draft";
import {
  readDraftProgress,
  withDraftProgress,
  type FsdDraftPhase,
} from "@/lib/fsd/draft-progress";
import {
  normalizeFsdFields,
  renumberRequirements,
  type FsdFields,
  type FsdRequirement,
} from "@/lib/fsd/types";
import { asReportV2 } from "@/lib/report-v2/types";
import { prisma } from "@/lib/prisma";

function asJson(value: Record<string, unknown>): Prisma.InputJsonValue {
  return value as Prisma.InputJsonValue;
}

function appBaseUrl(): string {
  return (
    process.env.NEXT_PUBLIC_APP_URL?.trim() ||
    process.env.BETTER_AUTH_URL?.trim() ||
    "http://localhost:3000"
  ).replace(/\/$/, "");
}

export type CreateFsdInput = {
  partyName: string;
  partyEmail: string;
  partyAddress?: string | null;
  userId?: string | null;
  leadId?: string | null;
  analysisId?: string | null;
  adminNotes?: string | null;
  fields?: Partial<FsdFields> | null;
  /** When true (default), AI/fallback seed from lead + blueprint + chat. */
  seedFromContext?: boolean;
  /**
   * When true, create a scaffold immediately and leave AI drafting for
   * `runFsdAiDraft` (live progress UI). Default false for sync callers.
   */
  deferAiDraft?: boolean;
};

async function setFsdDraftPhase(
  id: string,
  phase: FsdDraftPhase,
  extra?: { message?: string; error?: string; fields?: FsdFields },
) {
  const existing = await prisma.fsdDocument.findUnique({ where: { id } });
  if (!existing) return null;
  const current =
    existing.fields && typeof existing.fields === "object"
      ? (existing.fields as Record<string, unknown>)
      : {};
  const prev = readDraftProgress(current);
  const baseFields = extra?.fields
    ? (extra.fields as unknown as Record<string, unknown>)
    : current;
  return prisma.fsdDocument.update({
    where: { id },
    data: {
      fields: asJson(
        withDraftProgress(baseFields, {
          phase,
          message: extra?.message,
          error: extra?.error,
          startedAt: prev?.startedAt,
        }),
      ),
    },
  });
}

async function loadSeedContext(input: {
  leadId?: string | null;
  analysisId?: string | null;
}) {
  let lead: {
    name: string;
    email: string;
    interest: string | null;
    message: string | null;
    metadata: unknown;
    userId: string | null;
  } | null = null;

  if (input.leadId) {
    lead = await prisma.lead.findUnique({
      where: { id: input.leadId },
      select: {
        name: true,
        email: true,
        interest: true,
        message: true,
        metadata: true,
        userId: true,
      },
    });
  }

  const meta =
    lead?.metadata && typeof lead.metadata === "object"
      ? (lead.metadata as Record<string, unknown>)
      : {};
  const analysisId =
    input.analysisId ||
    (typeof meta.analysisId === "string" ? meta.analysisId : null);

  let reportJson: unknown = null;
  let consultantTranscript: string | null = null;

  if (analysisId) {
    const proposal = await prisma.proposal.findUnique({
      where: { analysisId },
      select: { reportJson: true },
    });
    reportJson = proposal?.reportJson ?? null;

    const session = await prisma.consultantSession.findFirst({
      where: { analysisId },
      select: {
        messages: {
          orderBy: { createdAt: "asc" },
          take: 40,
          select: { role: true, content: true },
        },
      },
    });
    if (session?.messages.length) {
      consultantTranscript = session.messages
        .map((m) => `${m.role}: ${m.content}`)
        .join("\n");
    }
  }

  return { lead, analysisId, reportJson, consultantTranscript };
}

export async function createFsdDocument(input: CreateFsdInput) {
  if (!input.leadId?.trim()) {
    throw new Error("Select a registered client project (build request) first");
  }

  const email = input.partyEmail.trim().toLowerCase();
  const partyName = input.partyName.trim();
  if (!email || !partyName) {
    throw new Error("Client name and email are required");
  }

  const number = await nextDocumentNumber("FSD");
  const seed = input.seedFromContext !== false;
  const deferAi = Boolean(input.deferAiDraft);

  const context = seed
    ? await loadSeedContext({
        leadId: input.leadId,
        analysisId: input.analysisId,
      })
    : {
        lead: null,
        analysisId: input.analysisId ?? null,
        reportJson: null,
        consultantTranscript: null,
      };

  let fields: FsdFields;
  if (input.fields && Object.keys(input.fields).length > 0 && !seed) {
    fields = normalizeFsdFields(input.fields);
  } else if (deferAi) {
    // Fast scaffold so the UI can show live progress while AI runs.
    fields = fallbackFsdFields({
      partyName,
      leadName: context.lead?.name,
      leadInterest: context.lead?.interest,
      leadMessage: context.lead?.message,
      metadata: context.lead?.metadata,
      reportJson: context.reportJson,
    });
  } else {
    const drafted = await draftFsdFields({
      partyName,
      leadName: context.lead?.name,
      leadInterest: context.lead?.interest,
      leadMessage: context.lead?.message,
      metadata: context.lead?.metadata,
      reportJson: context.reportJson,
      consultantTranscript: context.consultantTranscript,
    });
    fields = normalizeFsdFields({
      ...drafted,
      ...(input.fields ?? {}),
      requirements: renumberRequirements(
        ((input.fields?.requirements as FsdRequirement[] | undefined) ??
          drafted.requirements) as FsdRequirement[],
      ),
    });
  }

  const startedAt = new Date().toISOString();
  const storedFields = deferAi
    ? withDraftProgress(fields as unknown as Record<string, unknown>, {
        phase: "QUEUED",
        message: "Draft queued",
        startedAt,
      })
    : withDraftProgress(fields as unknown as Record<string, unknown>, {
        phase: "READY",
        message: "Draft ready",
        startedAt,
      });

  return prisma.fsdDocument.create({
    data: {
      number,
      status: "DRAFT",
      email,
      partyName,
      partyEmail: email,
      partyAddress: input.partyAddress?.trim() || null,
      userId: input.userId || context.lead?.userId || null,
      leadId: input.leadId || null,
      analysisId: context.analysisId || null,
      adminNotes: input.adminNotes?.trim() || null,
      fields: asJson(storedFields),
    },
  });
}

/** Background AI pass — updates `__draftProgress` so the admin UI can poll. */
export async function runFsdAiDraft(id: string): Promise<void> {
  const existing = await prisma.fsdDocument.findUnique({ where: { id } });
  if (!existing) return;
  if (existing.status !== "DRAFT") return;

  const progress = readDraftProgress(existing.fields);
  if (progress?.phase === "READY") return;

  try {
    await setFsdDraftPhase(id, "LOADING_CONTEXT", {
      message: "Loading build request, blueprint, and consultant chat…",
    });

    const context = await loadSeedContext({
      leadId: existing.leadId,
      analysisId: existing.analysisId,
    });

    await setFsdDraftPhase(id, "DRAFTING_AI", {
      message: "Gemini is drafting purpose, scope, and FR requirements…",
    });

    const drafted = await draftFsdFields({
      partyName: existing.partyName,
      leadName: context.lead?.name,
      leadInterest: context.lead?.interest,
      leadMessage: context.lead?.message,
      metadata: context.lead?.metadata,
      reportJson: context.reportJson,
      consultantTranscript: context.consultantTranscript,
    });

    await setFsdDraftPhase(id, "STRUCTURING", {
      message: "Structuring requirements, screens, and data model…",
    });

    const fields = normalizeFsdFields({
      ...drafted,
      requirements: renumberRequirements(drafted.requirements),
    });

    await setFsdDraftPhase(id, "READY", {
      message: "Draft ready — you can edit before approve",
      fields,
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "AI draft failed";
    console.error("[fsd] runFsdAiDraft failed:", error);
    await setFsdDraftPhase(id, "FAILED", {
      message: "Draft failed — scaffold is still editable",
      error: message,
    });
  }
}

export async function updateFsdDraft(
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
  const existing = await prisma.fsdDocument.findUnique({ where: { id } });
  if (!existing) throw new Error("Document not found");
  if (existing.status !== "DRAFT") {
    throw new Error("Only draft documents can be edited");
  }

  const email = data.partyEmail?.trim().toLowerCase();
  let nextFields: FsdFields | undefined;
  if (data.fields) {
    nextFields = normalizeFsdFields({
      ...(existing.fields as object),
      ...data.fields,
    });
    if (Array.isArray(data.fields.requirements)) {
      nextFields = {
        ...nextFields,
        requirements: renumberRequirements(nextFields.requirements),
      };
    }
  }

  return prisma.fsdDocument.update({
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
      fields: nextFields,
      leadId: data.leadId === undefined ? undefined : data.leadId,
      analysisId: data.analysisId === undefined ? undefined : data.analysisId,
      userId: data.userId === undefined ? undefined : data.userId,
    },
  });
}

export async function approveFsdDocument(id: string, approvedBy: string) {
  const existing = await prisma.fsdDocument.findUnique({ where: { id } });
  if (!existing) throw new Error("Document not found");
  if (existing.status !== "DRAFT" && existing.status !== "APPROVED") {
    throw new Error("Only draft documents can be approved");
  }
  return prisma.fsdDocument.update({
    where: { id },
    data: {
      status: "APPROVED",
      approvedAt: new Date(),
      approvedBy,
    },
  });
}

export async function voidFsdDocument(id: string) {
  const existing = await prisma.fsdDocument.findUnique({ where: { id } });
  if (!existing) throw new Error("Document not found");
  if (existing.status === "VOID") return existing;
  return prisma.fsdDocument.update({
    where: { id },
    data: { status: "VOID" },
  });
}

export async function markFsdSent(id: string) {
  const existing = await prisma.fsdDocument.findUnique({ where: { id } });
  if (!existing) throw new Error("Document not found");
  if (existing.status !== "APPROVED" && existing.status !== "SENT") {
    throw new Error("Approve the document before sending");
  }
  return prisma.fsdDocument.update({
    where: { id },
    data: {
      status: "SENT",
      sentAt: existing.sentAt ?? new Date(),
    },
  });
}

export async function markFsdSignedReceived(id: string, signedPdfKey: string) {
  const existing = await prisma.fsdDocument.findUnique({ where: { id } });
  if (!existing) throw new Error("Document not found");
  if (
    existing.status !== "SENT" &&
    existing.status !== "SIGNED_RECEIVED" &&
    existing.status !== "APPROVED"
  ) {
    throw new Error("Document must be sent before filing a signed copy");
  }
  return prisma.fsdDocument.update({
    where: { id },
    data: {
      status: "SIGNED_RECEIVED",
      signedPdfKey,
    },
  });
}

export function fsdDocumentToPayload(doc: FsdDocument) {
  const company = billingCompany();
  const fields = normalizeFsdFields(doc.fields);
  return {
    number: doc.number,
    status: doc.status,
    issuedAt: doc.issuedAt.toISOString(),
    effectiveDate: (doc.approvedAt ?? doc.issuedAt).toISOString(),
    partyName: doc.partyName,
    partyEmail: doc.partyEmail,
    partyAddress: doc.partyAddress,
    documentTitle: fields.documentTitle,
    projectName: fields.projectName,
    purpose: fields.purpose,
    scope: fields.scope,
    roles: fields.roles,
    requirements: fields.requirements,
    screens: fields.screens,
    dataModel: fields.dataModel,
    nfrs: fields.nfrs,
    integrations: fields.integrations,
    outOfScope: fields.outOfScope,
    assumptions: fields.assumptions,
    openQuestions: fields.openQuestions,
    footerNote: fields.footerNote,
    portalUrl: `${appBaseUrl()}/dashboard/fsds`,
    company,
  };
}

/** Convenience for create UI: pull report summary label if available. */
export function fsdProjectHintFromReport(reportJson: unknown): string | null {
  const report = asReportV2(reportJson);
  return report?.recommendedServices?.[0]?.service ?? null;
}
