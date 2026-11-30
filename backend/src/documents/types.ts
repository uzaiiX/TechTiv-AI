import { z } from "zod";

const evidenceRefItem = z.object({
  evidenceRefs: z.array(z.string()).default([]),
});

export const reportV2Schema = z.object({
  version: z.literal("2.0"),
  generatedAt: z.string(),
  coverage: z.object({
    score: z.number(),
    status: z.enum(["complete", "partial", "limited"]),
    covered: z.array(z.string()),
    missing: z.array(z.string()),
    evidenceCount: z.number(),
  }),
  businessProfile: z.object({
    summary: z.string(),
    industry: z.string(),
    teamSize: z.string(),
    operatingModel: z.string(),
  }),
  executiveSummary: z.string(),
  scorecard: z.array(
    evidenceRefItem.extend({
      dimension: z.string(),
      score: z.number(),
      rationale: z.string(),
    }),
  ),
  findings: z.array(
    evidenceRefItem.extend({
      title: z.string(),
      category: z.string(),
      severity: z.enum(["high", "medium", "low"]),
      summary: z.string(),
    }),
  ),
  competitors: z.array(
    evidenceRefItem.extend({
      name: z.string(),
      url: z.string().optional(),
      positioning: z.string(),
      verified: z.boolean(),
    }),
  ),
  opportunities: z.array(
    evidenceRefItem.extend({
      title: z.string(),
      outcome: z.string(),
      workflow: z.string(),
      type: z.enum([
        "ai_opportunity",
        "automation_opportunity",
        "ai_agent",
        "chatbot_voice_ai",
        "web_app_development",
      ]),
      impact: z.enum(["high", "medium", "low"]),
      effort: z.enum(["high", "medium", "low"]),
      integrations: z.array(z.string()),
    }),
  ),
  stackArchitecture: z.array(
    evidenceRefItem.extend({
      layer: z.string(),
      recommendation: z.string(),
      reason: z.string(),
    }),
  ),
  currentTechStack: z
    .array(
      z.object({
        category: z.string(),
        tool: z.string(),
        notes: z.string(),
      }),
    )
    .optional()
    .default([]),
  socialGrowth: z
    .array(
      evidenceRefItem.extend({
        platform: z.string(),
        finding: z.string(),
        recommendation: z.string(),
      }),
    )
    .optional()
    .default([]),
  recommendedServices: z
    .array(
      z.object({
        problem: z.string(),
        service: z.string(),
        techStack: z.array(z.string()),
        estimatedScope: z.string(),
        estimatedTimelineWeeks: z.number(),
        ctaLabel: z.string(),
      }),
    )
    .optional()
    .default([]),
  roadmap: z.array(
    z.object({
      phase: z.string(),
      objective: z.string(),
      deliverables: z.array(z.string()),
      dependencies: z.array(z.string()),
      estimatedWeeks: z.number(),
    }),
  ),
  risks: z.array(z.string()),
  assumptions: z.array(z.string()),
  unknowns: z.array(z.string()),
  confidence: z.object({
    level: z.enum(["high", "medium", "low"]),
    rationale: z.string(),
  }),
  pricing: z
    .object({
      engineVersion: z.string(),
      costEstimateUSD: z.number(),
      timelineWeeks: z.number(),
      range: z.object({ lowUSD: z.number(), highUSD: z.number() }),
      lineItems: z.array(
        z.object({ label: z.string(), amountUSD: z.number() }),
      ),
      assumptions: z.array(z.string()),
    })
    .optional(),
  roi: z
    .object({
      available: z.boolean(),
      missingInputs: z.array(z.string()).optional(),
      note: z.string().optional(),
      scenarios: z
        .record(
          z.string(),
          z.object({
            annualBenefitUSD: z.number(),
            paybackMonths: z.number(),
          }),
        )
        .optional(),
    })
    .optional(),
});

export type ReportV2Payload = z.infer<typeof reportV2Schema>;

export const blueprintPayloadSchema = z.object({
  analysisId: z.string().min(1),
  domain: z.string().min(1),
  leadEmail: z.string().nullable().optional(),
  generatedAt: z.string(),
  appBaseUrl: z.string().url(),
  report: reportV2Schema,
});

export type BlueprintPayload = z.infer<typeof blueprintPayloadSchema>;

const companySchema = z.object({
  name: z.string(),
  addressLines: z.array(z.string()),
  email: z.string(),
  taxId: z.string().nullable().optional(),
  website: z.string().optional(),
});

const lineItemSchema = z.object({
  description: z.string(),
  quantity: z.number(),
  unitAmountCents: z.number(),
  amountCents: z.number(),
});

export const invoicePayloadSchema = z.object({
  number: z.string().min(1),
  status: z.string().default("Paid"),
  email: z.string().min(1),
  customerName: z.string().nullable().optional(),
  currency: z.string().default("usd"),
  amountCents: z.number(),
  taxCents: z.number().default(0),
  subtotalCents: z.number(),
  lineItems: z.array(lineItemSchema),
  periodStart: z.string().nullable().optional(),
  periodEnd: z.string().nullable().optional(),
  paidAt: z.string(),
  issuedAt: z.string(),
  paymentMethodLabel: z.string().nullable().optional(),
  stripeInvoiceId: z.string().nullable().optional(),
  stripePaymentIntentId: z.string().nullable().optional(),
  memo: z.string().nullable().optional(),
  planName: z.string().nullable().optional(),
  domain: z.string().nullable().optional(),
  manageUrl: z.string().url(),
  company: companySchema,
});

export type InvoicePayload = z.infer<typeof invoicePayloadSchema>;

export const subscriberPackagePayloadSchema = z.object({
  number: z.string().min(1),
  email: z.string().min(1),
  issuedAt: z.string(),
  periodStart: z.string().nullable().optional(),
  periodEnd: z.string().nullable().optional(),
  amountCents: z.number(),
  currency: z.string().default("usd"),
  planKey: z.string(),
  planName: z.string(),
  interval: z.enum(["month", "year"]),
  creditsPerPeriod: z.number(),
  seats: z.number(),
  features: z.array(z.string()),
  yearlySavingsCents: z.number().nullable().optional(),
  monthsFreeOnYearly: z.number().optional(),
  manageUrl: z.string().url(),
  memo: z.string().nullable().optional(),
  company: companySchema,
});

export type SubscriberPackagePayload = z.infer<
  typeof subscriberPackagePayloadSchema
>;

const agreementSectionSchema = z.object({
  heading: z.string().min(1),
  body: z.string().min(1),
});

export const ndaPayloadSchema = z.object({
  number: z.string().min(1),
  status: z.string(),
  issuedAt: z.string(),
  effectiveDate: z.string(),
  partyName: z.string().min(1),
  partyEmail: z.string().min(1),
  partyAddress: z.string().nullable().optional(),
  documentTitle: z.string().min(1),
  sections: z.array(agreementSectionSchema).min(1),
  footerNote: z.string().min(1),
  portalUrl: z.string().url(),
  company: companySchema,
});

export type NdaPayload = z.infer<typeof ndaPayloadSchema>;

export const servicesAgreementPayloadSchema = z.object({
  number: z.string().min(1),
  status: z.string(),
  issuedAt: z.string(),
  effectiveDate: z.string(),
  partyName: z.string().min(1),
  partyEmail: z.string().min(1),
  partyAddress: z.string().nullable().optional(),
  documentTitle: z.string().min(1),
  planName: z.string().nullable().optional(),
  sections: z.array(agreementSectionSchema).min(1),
  footerNote: z.string().min(1),
  portalUrl: z.string().url(),
  company: companySchema,
});

export type ServicesAgreementPayload = z.infer<
  typeof servicesAgreementPayloadSchema
>;

export const fsdPayloadSchema = z.object({
  number: z.string().min(1),
  status: z.string(),
  issuedAt: z.string(),
  effectiveDate: z.string(),
  partyName: z.string().min(1),
  partyEmail: z.string().min(1),
  partyAddress: z.string().nullable().optional(),
  documentTitle: z.string().min(1),
  projectName: z.string().min(1),
  purpose: z.string().min(1),
  scope: z.string().min(1),
  roles: z.array(
    z.object({
      role: z.string().min(1),
      canDo: z.string(),
    }),
  ),
  requirements: z
    .array(
      z.object({
        id: z.string().min(1),
        name: z.string().min(1),
        priority: z.enum(["must", "should", "could"]),
        behavior: z.string(),
        inputs: z.string(),
        outputs: z.string(),
        rules: z.string(),
      }),
    )
    .min(1),
  screens: z.array(
    z.object({
      name: z.string().min(1),
      purpose: z.string(),
      states: z.string(),
    }),
  ),
  dataModel: z.array(
    z.object({
      entity: z.string().min(1),
      fields: z.string(),
      relationships: z.string(),
    }),
  ),
  nfrs: z.array(z.string()),
  integrations: z.array(
    z.object({
      system: z.string().min(1),
      dataFlow: z.string(),
    }),
  ),
  outOfScope: z.array(z.string()),
  assumptions: z.array(z.string()),
  openQuestions: z.array(z.string()),
  footerNote: z.string().min(1),
  portalUrl: z.string().url(),
  company: companySchema,
});

export type FsdPayload = z.infer<typeof fsdPayloadSchema>;

/** Tabular admin report (Crystal-style) rendered via Chromium. */
export const adminReportPayloadSchema = z.object({
  number: z.string().min(1),
  title: z.string().min(1),
  description: z.string(),
  footnote: z.string().optional(),
  generatedAt: z.string(),
  periodLabel: z.string().optional(),
  summary: z.array(
    z.object({
      label: z.string(),
      value: z.union([z.string(), z.number()]),
    }),
  ),
  columns: z
    .array(
      z.object({
        key: z.string().min(1),
        label: z.string().min(1),
      }),
    )
    .min(1),
  rows: z.array(z.record(z.string(), z.union([z.string(), z.number(), z.null()]))),
  company: companySchema,
});

export type AdminReportPayload = z.infer<typeof adminReportPayloadSchema>;

export const renderRequestSchema = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("blueprint"),
    payload: blueprintPayloadSchema,
  }),
  z.object({
    type: z.literal("invoice"),
    payload: invoicePayloadSchema,
  }),
  z.object({
    type: z.literal("subscriber_package"),
    payload: subscriberPackagePayloadSchema,
  }),
  z.object({
    type: z.literal("nda"),
    payload: ndaPayloadSchema,
  }),
  z.object({
    type: z.literal("agreement"),
    payload: servicesAgreementPayloadSchema,
  }),
  z.object({
    type: z.literal("fsd"),
    payload: fsdPayloadSchema,
  }),
  z.object({
    type: z.literal("admin_report"),
    payload: adminReportPayloadSchema,
  }),
]);

export type RenderRequest = z.infer<typeof renderRequestSchema>;
