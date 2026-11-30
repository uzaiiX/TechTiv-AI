import { asReportV2 } from "@/lib/report-v2/types";
import {
  defaultFsdFields,
  normalizeFsdFields,
  renumberRequirements,
  type FsdFields,
} from "@/lib/fsd/types";

type LeadMeta = {
  analysisId?: string;
  analysisDomain?: string;
  service?: string;
  problem?: string;
  techStack?: string[];
  estimatedScope?: string;
  estimatedTimelineWeeks?: number;
};

function asMeta(value: unknown): LeadMeta {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  const row = value as Record<string, unknown>;
  return {
    analysisId: typeof row.analysisId === "string" ? row.analysisId : undefined,
    analysisDomain:
      typeof row.analysisDomain === "string" ? row.analysisDomain : undefined,
    service: typeof row.service === "string" ? row.service : undefined,
    problem: typeof row.problem === "string" ? row.problem : undefined,
    techStack: Array.isArray(row.techStack)
      ? row.techStack.filter((item): item is string => typeof item === "string")
      : undefined,
    estimatedScope:
      typeof row.estimatedScope === "string" ? row.estimatedScope : undefined,
    estimatedTimelineWeeks:
      typeof row.estimatedTimelineWeeks === "number"
        ? row.estimatedTimelineWeeks
        : undefined,
  };
}

function extractJsonObject(text: string): unknown {
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const raw = (fenced?.[1] ?? text).trim();
  const start = raw.indexOf("{");
  const end = raw.lastIndexOf("}");
  if (start < 0 || end <= start) throw new Error("No JSON object in model output");
  return JSON.parse(raw.slice(start, end + 1)) as unknown;
}

/** Deterministic seed when Gemini is unavailable or fails. */
export function fallbackFsdFields(input: {
  partyName: string;
  leadName?: string | null;
  leadInterest?: string | null;
  leadMessage?: string | null;
  metadata?: unknown;
  reportJson?: unknown;
}): FsdFields {
  const meta = asMeta(input.metadata);
  const report = asReportV2(input.reportJson);
  const projectName =
    meta.service?.trim() ||
    input.leadInterest?.trim() ||
    meta.analysisDomain?.trim() ||
    `${input.partyName} build`;

  const purposeParts = [
    meta.problem?.trim(),
    input.leadMessage?.trim(),
    report?.executiveSummary?.slice(0, 400),
  ].filter(Boolean);

  const scope =
    meta.estimatedScope?.trim() ||
    (meta.estimatedTimelineWeeks
      ? `Initial delivery scoped at about ${meta.estimatedTimelineWeeks} week(s).`
      : null);

  const base = defaultFsdFields({
    projectName,
    purpose: purposeParts[0] ?? null,
    scope,
  });

  const fromServices = (report?.recommendedServices ?? [])
    .slice(0, 5)
    .map((item, index) => ({
      id: `FR-${index + 1}`,
      name: item.service,
      priority: "must" as const,
      behavior: item.problem,
      inputs: "Agreed client inputs and access for this service.",
      outputs: item.estimatedScope,
      rules: `Target timeline about ${item.estimatedTimelineWeeks} week(s). Stack: ${item.techStack.join(", ") || "as agreed"}.`,
    }));

  const fromOpps = (report?.opportunities ?? [])
    .slice(0, 5)
    .map((item, index) => ({
      id: `FR-${index + 1}`,
      name: item.title,
      priority:
        item.impact === "high"
          ? ("must" as const)
          : item.impact === "medium"
            ? ("should" as const)
            : ("could" as const),
      behavior: item.outcome,
      inputs: "Client data and systems required for this workflow.",
      outputs: item.workflow,
      rules: `Effort: ${item.effort}. Integrations: ${item.integrations.join(", ") || "none listed"}.`,
    }));

  const requirements = fromServices.length
    ? fromServices
    : fromOpps.length
      ? fromOpps
      : base.requirements;

  const integrations = (meta.techStack ?? []).map((tool) => ({
    system: tool,
    dataFlow: "Integrate as needed for the scoped workflows.",
  }));

  const assumptions = [
    ...(report?.assumptions ?? []).slice(0, 5),
    ...base.assumptions,
  ];
  const openQuestions = (report?.unknowns ?? []).slice(0, 5);
  const outOfScope = [
    ...(report?.risks ?? []).slice(0, 3).map((r) => `Deferred risk handling: ${r}`),
    ...base.outOfScope,
  ];

  return normalizeFsdFields({
    ...base,
    projectName,
    purpose: purposeParts.join("\n\n") || base.purpose,
    scope: scope || base.scope,
    requirements: renumberRequirements(requirements),
    integrations: integrations.length ? integrations : base.integrations,
    assumptions,
    openQuestions,
    outOfScope,
    nfrs: base.nfrs,
  });
}

const GEMINI_DRAFT_TIMEOUT_MS = 12_000;

async function draftWithGemini(prompt: string): Promise<FsdFields | null> {
  const key = process.env.GEMINI_API_KEY?.trim();
  if (!key) return null;
  const model =
    process.env.GEMINI_CHAT_MODEL?.trim() || "gemini-2.5-flash";

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), GEMINI_DRAFT_TIMEOUT_MS);

  try {
    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(key)}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [{ role: "user", parts: [{ text: prompt }] }],
          generation_config: {
            temperature: 0.2,
            maxOutputTokens: 2048,
            response_mime_type: "application/json",
          },
        }),
        signal: controller.signal,
      },
    );
    const payload = (await response.json()) as {
      error?: { message?: string };
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    };
    if (!response.ok || payload.error) {
      console.error("[fsd/ai-draft] Gemini error:", payload.error?.message);
      return null;
    }
    const text = payload.candidates?.[0]?.content?.parts
      ?.map((part) => part.text ?? "")
      .join("\n")
      .trim();
    if (!text) return null;
    return normalizeFsdFields(extractJsonObject(text));
  } catch (error) {
    if (error instanceof Error && error.name === "AbortError") {
      console.warn(
        `[fsd/ai-draft] Gemini timed out after ${GEMINI_DRAFT_TIMEOUT_MS}ms — using fallback draft`,
      );
    } else {
      console.error("[fsd/ai-draft] Gemini failed:", error);
    }
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export async function draftFsdFields(input: {
  partyName: string;
  leadName?: string | null;
  leadInterest?: string | null;
  leadMessage?: string | null;
  metadata?: unknown;
  reportJson?: unknown;
  consultantTranscript?: string | null;
}): Promise<FsdFields> {
  const fallback = fallbackFsdFields(input);
  const meta = asMeta(input.metadata);
  const report = asReportV2(input.reportJson);
  const hasRichContext = Boolean(
    report ||
      (input.consultantTranscript &&
        input.consultantTranscript.trim().length > 40) ||
      meta.service ||
      meta.problem ||
      (input.leadMessage && input.leadMessage.trim().length > 20),
  );

  // Manual create with only name/email — skip Gemini and return the scaffold immediately.
  if (!hasRichContext) {
    return fallback;
  }

  const context = {
    client: input.partyName,
    leadName: input.leadName,
    interest: input.leadInterest,
    message: input.leadMessage,
    serviceRequest: meta,
    businessProfile: report?.businessProfile ?? null,
    executiveSummary: report?.executiveSummary ?? null,
    opportunities: (report?.opportunities ?? []).slice(0, 8),
    recommendedServices: (report?.recommendedServices ?? []).slice(0, 6),
    roadmap: (report?.roadmap ?? []).slice(0, 6),
    assumptions: (report?.assumptions ?? []).slice(0, 6),
    unknowns: (report?.unknowns ?? []).slice(0, 6),
    risks: (report?.risks ?? []).slice(0, 6),
    consultantTranscript: input.consultantTranscript?.slice(0, 6000) ?? null,
  };

  const prompt = `You are a senior business analyst writing a build-ready Functional Specification Document (FSD) for TechTivAI.

Return ONLY a JSON object with this exact shape:
{
  "documentTitle": string,
  "projectName": string,
  "purpose": string,
  "scope": string,
  "roles": [{"role": string, "canDo": string}],
  "requirements": [{"id": "FR-1", "name": string, "priority": "must"|"should"|"could", "behavior": string, "inputs": string, "outputs": string, "rules": string}],
  "screens": [{"name": string, "purpose": string, "states": string}],
  "dataModel": [{"entity": string, "fields": string, "relationships": string}],
  "nfrs": [string],
  "integrations": [{"system": string, "dataFlow": string}],
  "outOfScope": [string],
  "assumptions": [string],
  "openQuestions": [string],
  "footerNote": string
}

Rules:
- Number requirements FR-1, FR-2, … consecutively.
- Each requirement must be concrete enough for an engineer to build without guessing.
- Prefer must/should/could priorities (MoSCoW).
- Ground the draft in the context below; do not invent unrelated products.
- Keep language professional and concise.

Context:
${JSON.stringify(context, null, 2)}`;

  const ai = await draftWithGemini(prompt);
  if (!ai) return fallback;

  return normalizeFsdFields({
    ...ai,
    requirements: renumberRequirements(ai.requirements),
    footerNote: ai.footerNote || fallback.footerNote,
    documentTitle: ai.documentTitle || fallback.documentTitle,
  });
}
