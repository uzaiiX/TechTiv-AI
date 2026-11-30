/** One numbered clause in an NDA or services agreement. Admin can edit all of these. */
export type AgreementSection = {
  heading: string;
  body: string;
};

export type NdaFields = {
  documentTitle: string;
  sections: AgreementSection[];
  footerNote: string;
  /** @deprecated legacy — migrated into sections */
  purpose?: string;
  termYears?: number;
  governingLaw?: string;
  customClauses?: string | null;
};

export type AgreementFields = {
  documentTitle: string;
  planName?: string | null;
  planId?: string | null;
  features?: string[];
  sections: AgreementSection[];
  footerNote: string;
  /** @deprecated legacy — migrated into sections */
  scope?: string;
  deliverables?: string;
  timeline?: string;
  feesSummary?: string;
  setupFee?: string | null;
  paymentSchedule?: string;
  clientResponsibilities?: string;
  termMonths?: number | null;
  governingLaw?: string;
  customClauses?: string | null;
};

export type AgreementFieldsPayload = NdaFields | AgreementFields;

const DEFAULT_FOOTER =
  "Download this document from your TechTivAI portal. Sign offline and return the signed PDF to the email shown on this letterhead.";

export function defaultNdaFields(): NdaFields {
  return {
    documentTitle: "Mutual Non-Disclosure Agreement",
    footerNote: DEFAULT_FOOTER,
    sections: [
      {
        heading: "1. Purpose",
        body: "The parties wish to share confidential information for evaluating a potential business relationship and related technical, commercial, and product discussions between the parties.",
      },
      {
        heading: "2. Confidential Information",
        body: "Confidential Information means non-public information disclosed by either party in any form that is marked confidential or that a reasonable person would understand to be confidential, including business plans, technical materials, pricing, customer data, product roadmaps, and the existence of these discussions.",
      },
      {
        heading: "3. Exclusions",
        body: "Confidential Information does not include information that is public through no fault of the receiving party, was already known without restriction, is received lawfully from a third party, or is independently developed without use of the disclosing party's information.",
      },
      {
        heading: "4. Obligations",
        body: "Each receiving party will use Confidential Information only for the Purpose, protect it with at least reasonable care, and disclose it only to representatives who need it for the Purpose and are bound by confidentiality obligations at least as protective as this agreement.",
      },
      {
        heading: "5. Required disclosure",
        body: "A party may disclose Confidential Information if required by law, after giving prompt notice where legally permitted and disclosing only what is required.",
      },
      {
        heading: "6. Return or destruction",
        body: "On written request, the receiving party will return or destroy Confidential Information, except copies required by law or routine backups, which remain subject to this agreement.",
      },
      {
        heading: "7. Term",
        body: "This agreement covers disclosures for three (3) years from the effective date. Confidentiality obligations continue for three (3) years after disclosure, and for trade secrets for as long as they remain trade secrets.",
      },
      {
        heading: "8. Governing law",
        body: "This agreement is governed by the laws of England and Wales.",
      },
    ],
  };
}

export function defaultAgreementFields(input?: {
  planName?: string | null;
  planId?: string | null;
  features?: string[];
  monthly?: number | null;
  setup?: number | null;
}): AgreementFields {
  const planName = input?.planName?.trim() || "Custom engagement";
  const monthly =
    typeof input?.monthly === "number" ? `$${input.monthly}/month` : "As agreed in writing";
  const setup =
    typeof input?.setup === "number" ? `$${input.setup} setup fee` : null;
  const featureLines =
    input?.features && input.features.length > 0
      ? `\n\nIncluded features:\n${input.features.map((f) => `• ${f}`).join("\n")}`
      : "";

  return {
    documentTitle: "Services Agreement",
    planName,
    planId: input?.planId ?? null,
    features: input?.features ? [...input.features] : [],
    footerNote: DEFAULT_FOOTER,
    sections: [
      {
        heading: "1. Scope",
        body: `TechTivAI will deliver the ${planName} package as scoped with the client.${featureLines}`,
      },
      {
        heading: "2. Deliverables",
        body: "Deliverables and acceptance criteria will follow the agreed scope and any written change orders.",
      },
      {
        heading: "3. Timeline",
        body: "Timeline to be confirmed in writing at kickoff.",
      },
      {
        heading: "4. Fees and payment",
        body: [
          `Fees: ${monthly}.`,
          setup ? `Setup: ${setup}.` : null,
          "Payment schedule: Setup fee (if any) due on signature. Monthly fees billed in advance.",
        ]
          .filter(Boolean)
          .join("\n"),
      },
      {
        heading: "5. Client responsibilities",
        body: "Provide timely access, feedback, and credentials needed to deliver the work.",
      },
      {
        heading: "6. Changes",
        body: "Material changes to scope, timeline, or fees require written agreement (email is enough) before work continues under the new terms.",
      },
      {
        heading: "7. Intellectual property",
        body: "Subject to full payment, TechTivAI assigns to the client the deliverables created specifically for the client under this agreement. TechTivAI retains its pre-existing tools, frameworks, and know-how.",
      },
      {
        heading: "8. Term and termination",
        body: "Initial term is twelve (12) months, unless ended earlier by written notice. Either party may end for material breach if not cured within 14 days of notice.",
      },
      {
        heading: "9. Confidentiality",
        body: "Each party will keep the other's non-public business and technical information confidential and use it only to perform this agreement.",
      },
      {
        heading: "10. Governing law",
        body: "This agreement is governed by the laws of England and Wales.",
      },
    ],
  };
}

function asSections(value: unknown): AgreementSection[] | null {
  if (!Array.isArray(value)) return null;
  const sections = value
    .map((item) => {
      if (!item || typeof item !== "object") return null;
      const row = item as Record<string, unknown>;
      const heading = typeof row.heading === "string" ? row.heading.trim() : "";
      const body = typeof row.body === "string" ? row.body.trim() : "";
      if (!heading && !body) return null;
      return { heading: heading || "Section", body };
    })
    .filter((s): s is AgreementSection => s != null);
  return sections.length > 0 ? sections : null;
}

/** Upgrade legacy field shapes so older drafts still open and render. */
export function normalizeNdaFields(raw: unknown): NdaFields {
  const base = defaultNdaFields();
  if (!raw || typeof raw !== "object") return base;
  const data = raw as Record<string, unknown>;
  const sections = asSections(data.sections);
  if (sections) {
    return {
      documentTitle:
        typeof data.documentTitle === "string" && data.documentTitle.trim()
          ? data.documentTitle.trim()
          : base.documentTitle,
      sections,
      footerNote:
        typeof data.footerNote === "string" && data.footerNote.trim()
          ? data.footerNote.trim()
          : base.footerNote,
    };
  }

  // Legacy flat fields → sections
  const purpose =
    typeof data.purpose === "string" ? data.purpose : base.sections[0]?.body;
  const termYears =
    typeof data.termYears === "number" ? data.termYears : 3;
  const governingLaw =
    typeof data.governingLaw === "string"
      ? data.governingLaw
      : "England and Wales";
  const custom =
    typeof data.customClauses === "string" && data.customClauses.trim()
      ? data.customClauses.trim()
      : null;

  const migrated = defaultNdaFields();
  migrated.sections[0] = {
    heading: "1. Purpose",
    body: purpose || migrated.sections[0].body,
  };
  migrated.sections[6] = {
    heading: "7. Term",
    body: `This agreement covers disclosures for ${termYears} year(s) from the effective date. Confidentiality obligations continue for ${termYears} year(s) after disclosure, and for trade secrets for as long as they remain trade secrets.`,
  };
  migrated.sections[7] = {
    heading: "8. Governing law",
    body: `This agreement is governed by the laws of ${governingLaw}.`,
  };
  if (custom) {
    migrated.sections.push({ heading: "9. Additional terms", body: custom });
  }
  return migrated;
}

export function normalizeAgreementFields(raw: unknown): AgreementFields {
  const base = defaultAgreementFields();
  if (!raw || typeof raw !== "object") return base;
  const data = raw as Record<string, unknown>;
  const sections = asSections(data.sections);
  if (sections) {
    return {
      documentTitle:
        typeof data.documentTitle === "string" && data.documentTitle.trim()
          ? data.documentTitle.trim()
          : base.documentTitle,
      planName:
        typeof data.planName === "string" ? data.planName : base.planName,
      planId: typeof data.planId === "string" ? data.planId : base.planId,
      features: Array.isArray(data.features)
        ? data.features.filter((f): f is string => typeof f === "string")
        : base.features,
      sections,
      footerNote:
        typeof data.footerNote === "string" && data.footerNote.trim()
          ? data.footerNote.trim()
          : base.footerNote,
    };
  }

  const planName =
    typeof data.planName === "string" ? data.planName : base.planName;
  const features = Array.isArray(data.features)
    ? data.features.filter((f): f is string => typeof f === "string")
    : [];
  const migrated = defaultAgreementFields({
    planName,
    planId: typeof data.planId === "string" ? data.planId : null,
    features,
  });

  const setBody = (index: number, value: unknown, fallback: string) => {
    if (typeof value === "string" && value.trim()) {
      migrated.sections[index] = {
        ...migrated.sections[index],
        body: value.trim(),
      };
    } else if (fallback) {
      migrated.sections[index] = {
        ...migrated.sections[index],
        body: fallback,
      };
    }
  };

  setBody(0, data.scope, migrated.sections[0].body);
  setBody(1, data.deliverables, migrated.sections[1].body);
  setBody(2, data.timeline, migrated.sections[2].body);

  const feesParts = [
    typeof data.feesSummary === "string" ? `Fees: ${data.feesSummary}.` : null,
    typeof data.setupFee === "string" && data.setupFee
      ? `Setup: ${data.setupFee}.`
      : null,
    typeof data.paymentSchedule === "string"
      ? `Payment schedule: ${data.paymentSchedule}`
      : null,
  ].filter(Boolean);
  if (feesParts.length) {
    migrated.sections[3] = {
      heading: "4. Fees and payment",
      body: feesParts.join("\n"),
    };
  }

  setBody(4, data.clientResponsibilities, migrated.sections[4].body);

  if (typeof data.termMonths === "number") {
    migrated.sections[7] = {
      heading: "8. Term and termination",
      body: `Initial term is ${data.termMonths} month(s), unless ended earlier by written notice. Either party may end for material breach if not cured within 14 days of notice.`,
    };
  }
  if (typeof data.governingLaw === "string" && data.governingLaw.trim()) {
    migrated.sections[9] = {
      heading: "10. Governing law",
      body: `This agreement is governed by the laws of ${data.governingLaw.trim()}.`,
    };
  }
  if (typeof data.customClauses === "string" && data.customClauses.trim()) {
    migrated.sections.push({
      heading: `${migrated.sections.length + 1}. Additional terms`,
      body: data.customClauses.trim(),
    });
  }

  return migrated;
}
