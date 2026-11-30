/** Live draft phases shown while Gemini / fallback builds the FSD. */
export type FsdDraftPhase =
  | "QUEUED"
  | "LOADING_CONTEXT"
  | "DRAFTING_AI"
  | "STRUCTURING"
  | "READY"
  | "FAILED";

export type FsdDraftProgress = {
  phase: FsdDraftPhase;
  message?: string;
  error?: string;
  startedAt?: string;
  updatedAt?: string;
};

export type FsdDraftProgressStep = {
  phase: FsdDraftPhase;
  label: string;
  description: string;
};

export const FSD_DRAFT_PROGRESS_STEPS: FsdDraftProgressStep[] = [
  {
    phase: "QUEUED",
    label: "Queued",
    description: "FSD draft job is waiting to start",
  },
  {
    phase: "LOADING_CONTEXT",
    label: "Loading project context",
    description: "Pulling the build request, blueprint, and consultant chat",
  },
  {
    phase: "DRAFTING_AI",
    label: "Drafting with AI",
    description: "Gemini writes the first-pass purpose, scope, and FR list",
  },
  {
    phase: "STRUCTURING",
    label: "Structuring the document",
    description: "Normalizing requirements, screens, and data model",
  },
  {
    phase: "READY",
    label: "Ready to edit",
    description: "Draft is ready — review and edit before approve",
  },
];

const PHASE_ORDER: FsdDraftPhase[] = FSD_DRAFT_PROGRESS_STEPS.map(
  (step) => step.phase,
);

export function getDraftPhaseIndex(phase: FsdDraftPhase): number {
  if (phase === "FAILED") return -1;
  const index = PHASE_ORDER.indexOf(phase);
  return index >= 0 ? index : 0;
}

export function isTerminalDraftPhase(phase: FsdDraftPhase): boolean {
  return phase === "READY" || phase === "FAILED";
}

export function draftProgressPercent(phase: FsdDraftPhase): number {
  if (phase === "READY") return 100;
  if (phase === "FAILED") return 0;
  const index = getDraftPhaseIndex(phase);
  const max = PHASE_ORDER.length - 2;
  return Math.min(95, Math.round(((index + 1) / (max + 1)) * 100));
}

export function readDraftProgress(raw: unknown): FsdDraftProgress | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const row = raw as Record<string, unknown>;
  const nested = row.__draftProgress;
  if (!nested || typeof nested !== "object" || Array.isArray(nested)) return null;
  const progress = nested as Record<string, unknown>;
  const phase = progress.phase;
  if (
    phase !== "QUEUED" &&
    phase !== "LOADING_CONTEXT" &&
    phase !== "DRAFTING_AI" &&
    phase !== "STRUCTURING" &&
    phase !== "READY" &&
    phase !== "FAILED"
  ) {
    return null;
  }
  return {
    phase,
    message: typeof progress.message === "string" ? progress.message : undefined,
    error: typeof progress.error === "string" ? progress.error : undefined,
    startedAt:
      typeof progress.startedAt === "string" ? progress.startedAt : undefined,
    updatedAt:
      typeof progress.updatedAt === "string" ? progress.updatedAt : undefined,
  };
}

export function withDraftProgress(
  fields: Record<string, unknown>,
  progress: FsdDraftProgress,
): Record<string, unknown> {
  const now = new Date().toISOString();
  return {
    ...fields,
    __draftProgress: {
      ...progress,
      startedAt: progress.startedAt ?? now,
      updatedAt: now,
    },
  };
}

export function stripDraftProgress(
  fields: Record<string, unknown>,
): Record<string, unknown> {
  const { __draftProgress: _ignored, ...rest } = fields;
  return rest;
}
