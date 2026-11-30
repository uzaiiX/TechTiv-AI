"use client";

import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { AlertTriangle, CheckCircle2, Circle, Loader2 } from "lucide-react";
import {
  FSD_DRAFT_PROGRESS_STEPS,
  draftProgressPercent,
  getDraftPhaseIndex,
  isTerminalDraftPhase,
  readDraftProgress,
  type FsdDraftPhase,
  type FsdDraftProgress,
} from "@/lib/fsd/draft-progress";
import { Button } from "@/components/ui/button";
import { GlassPanel } from "@/components/ui/glass-panel";
import { cn } from "@/lib/utils";

type Props = {
  fsdId: string;
  projectLabel: string;
  clientLabel: string;
  onReady: (fsdId: string) => void;
  onCancel?: () => void;
};

export function FsdDraftProgressPanel({
  fsdId,
  projectLabel,
  clientLabel,
  onReady,
  onCancel,
}: Props) {
  const [progress, setProgress] = useState<FsdDraftProgress | null>({
    phase: "QUEUED",
    message: "Draft queued",
  });
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;

    const poll = async () => {
      try {
        const response = await fetch(`/api/admin/fsds/${fsdId}`);
        const body = (await response.json()) as {
          fsd?: { fields?: unknown };
          error?: string;
        };
        if (!response.ok || !body.fsd) {
          throw new Error(body.error || "Could not refresh draft status");
        }
        if (cancelled) return;

        const next =
          readDraftProgress(body.fsd.fields) ??
          ({ phase: "READY" } as FsdDraftProgress);
        setProgress(next);
        setError(null);

        if (next.phase === "READY") {
          onReady(fsdId);
          return;
        }
        if (!isTerminalDraftPhase(next.phase)) {
          timer = setTimeout(poll, 1200);
        }
      } catch (err) {
        if (cancelled) return;
        setError(
          err instanceof Error ? err.message : "Could not refresh status",
        );
        timer = setTimeout(poll, 2500);
      }
    };

    void poll();

    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
    };
  }, [fsdId, onReady]);

  const phase: FsdDraftPhase = progress?.phase ?? "QUEUED";
  const currentIndex = getDraftPhaseIndex(phase);
  const percent = draftProgressPercent(phase);
  const failed = phase === "FAILED";
  const ready = phase === "READY";

  return (
    <GlassPanel variant="elevated" className="space-y-6 p-5 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-xs uppercase tracking-wide text-text-muted">
            Draft in progress
          </p>
          <h2 className="mt-1 font-display text-xl font-semibold text-text-primary">
            {projectLabel}
          </h2>
          <p className="mt-1 text-sm text-text-muted">{clientLabel}</p>
        </div>
        <div className="text-right">
          <p className="font-display text-3xl font-bold text-text-primary">
            {failed ? "—" : `${percent}%`}
          </p>
          <p className="text-xs text-text-muted">complete</p>
        </div>
      </div>

      <div className="h-2 overflow-hidden rounded-full bg-bg-secondary">
        <motion.div
          className={cn(
            "h-full rounded-full",
            failed
              ? "bg-accent-rose"
              : "bg-gradient-to-r from-accent-cyan to-accent-lime",
          )}
          initial={{ width: 0 }}
          animate={{ width: `${failed ? 100 : percent}%` }}
          transition={{ duration: 0.4 }}
        />
      </div>

      <ol className="space-y-2">
        {FSD_DRAFT_PROGRESS_STEPS.filter((step) => step.phase !== "READY").map(
          (step) => {
            const stepIndex = getDraftPhaseIndex(step.phase);
            const complete = !failed && currentIndex > stepIndex;
            const active = !failed && !ready && currentIndex === stepIndex;

            return (
              <li
                key={step.phase}
                className={cn(
                  "flex items-start gap-3 rounded-xl border px-3 py-3",
                  active
                    ? "border-brand-cyan/30 bg-brand-cyan/10"
                    : "border-border-subtle bg-bg-secondary/40",
                )}
              >
                <span className="mt-0.5 shrink-0">
                  {complete ? (
                    <CheckCircle2 className="h-4 w-4 text-accent-lime" />
                  ) : active ? (
                    <Loader2 className="h-4 w-4 animate-spin text-brand-cyan" />
                  ) : (
                    <Circle className="h-4 w-4 text-text-muted" />
                  )}
                </span>
                <div>
                  <p className="text-sm font-medium text-text-primary">
                    {step.label}
                  </p>
                  <p className="mt-0.5 text-xs text-text-muted">
                    {active && progress?.message
                      ? progress.message
                      : step.description}
                  </p>
                </div>
              </li>
            );
          },
        )}
      </ol>

      <AnimatePresence>
        {failed || error ? (
          <motion.div
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            className="flex items-start gap-2 rounded-xl border border-accent-rose/30 bg-accent-rose/10 px-3 py-3 text-sm text-accent-rose"
          >
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            <div>
              <p>{progress?.error || error || "Draft failed"}</p>
              <p className="mt-1 text-xs text-text-muted">
                A scaffold draft was still saved — open it to edit manually.
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                <Button type="button" size="sm" onClick={() => onReady(fsdId)}>
                  Open draft
                </Button>
                {onCancel ? (
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    onClick={onCancel}
                  >
                    Back
                  </Button>
                ) : null}
              </div>
            </div>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </GlassPanel>
  );
}
