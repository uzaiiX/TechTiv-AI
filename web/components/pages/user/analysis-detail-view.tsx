"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowLeft, Download, Lock, MessageSquare, Mic } from "lucide-react";
import type { AnalysisDetail } from "@/lib/dashboard/types";
import { AnalysisProgressPanel } from "@/components/analysis/analysis-progress-panel";
import {
  ConsultationTranscript,
  ReportView,
} from "@/components/analysis/report-view";
import { Button } from "@/components/ui/button";
import { GlassPanel } from "@/components/ui/glass-panel";
import { Badge } from "@/components/ui/badge";
import { isTerminalStatus } from "@/lib/analysis/progress";

export function AnalysisDetailView({ detail }: { detail: AnalysisDetail }) {
  const proposal = detail.proposal;
  const report = proposal?.reportJson;
  const inFlight = !isTerminalStatus(detail.status);
  const [reportPublic, setReportPublic] = useState(detail.reportPublic);
  const [sharing, setSharing] = useState(false);

  return (
    <div className="space-y-7">
      <div>
        <Link
          href="/dashboard"
          className="inline-flex items-center gap-1.5 text-sm text-text-muted no-underline hover:text-brand-cyan"
        >
          <ArrowLeft size={14} /> Back to overview
        </Link>
        <div className="mt-4 flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="s-label">— Strategy report</p>
            <h1 className="mt-2 font-display text-3xl font-semibold text-text-primary">
              {detail.domain}
            </h1>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant={detail.status === "DONE" ? "lime" : "default"}>
              {detail.status}
            </Badge>
            {detail.status === "DONE" ? (
              <PortalActionButtons
                analysisId={detail.id}
                pdfUnlocked={detail.pdfUnlocked}
                hasReport={Boolean(report || proposal)}
              />
            ) : null}
          </div>
        </div>
      </div>

      {inFlight ? (
        <AnalysisProgressPanel
          analysisId={detail.id}
          email={detail.leadEmail}
          initialStatus={{
            analysisId: detail.id,
            domain: detail.domain,
            status: detail.status,
            errorMsg: detail.errorMsg,
            createdAt: detail.createdAt,
            completedAt: detail.completedAt,
            proposalId: proposal?.id ?? null,
            proposalStatus: proposal?.status ?? null,
            pdfUrl: proposal?.pdfUrl ?? null,
            emailCaptured: true,
          }}
        />
      ) : null}

      {detail.status === "FAILED" ? (
        <GlassPanel className="border-accent-rose/30 bg-accent-rose/10 p-6">
          <p className="text-lg font-semibold text-text-primary">Analysis paused</p>
          <p className="mt-2 text-base text-text-muted">{detail.errorMsg}</p>
        </GlassPanel>
      ) : null}

      {detail.status === "DONE" && report ? (
        <ReportView
          analysisId={detail.id}
          domain={detail.domain}
          leadEmail={detail.leadEmail}
          report={report}
          pdfUnlocked={detail.pdfUnlocked}
        />
      ) : null}

      {detail.status === "DONE" && proposal && !report ? (
        <GlassPanel className="p-6">
          <h2 className="font-display text-xl font-semibold text-text-primary">
            Legacy report
          </h2>
          <p className="mt-3 whitespace-pre-wrap text-base leading-relaxed text-text-muted">
            {proposal.narrativeText ??
              proposal.strategyJson?.businessSummary ??
              "This report predates the current report format."}
          </p>
        </GlassPanel>
      ) : null}

      {detail.status === "DONE" ? (
        <GlassPanel className="flex flex-col gap-3 p-5 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="font-medium text-text-primary">
              {reportPublic ? "This blueprint is public" : "This blueprint is private"}
            </p>
            <p className="mt-1 text-sm text-text-muted">
              {reportPublic
                ? "Anyone analyzing this website can open the public report. They can still run their own research."
                : "Only this account can open it. Make it public if other people should be able to read this report."}
            </p>
          </div>
          <Button
            type="button"
            size="sm"
            variant={reportPublic ? "outline" : "primary"}
            disabled={sharing}
            onClick={() => {
              setSharing(true);
              void fetch(`/api/analysis/${detail.id}/visibility`, {
                method: "PATCH",
                headers: { "content-type": "application/json" },
                body: JSON.stringify({ reportPublic: !reportPublic }),
              })
                .then(async (response) => {
                  const body = (await response.json()) as { reportPublic?: boolean };
                  if (response.ok && typeof body.reportPublic === "boolean") {
                    setReportPublic(body.reportPublic);
                  }
                })
                .finally(() => setSharing(false));
            }}
          >
            {sharing ? "Saving…" : reportPublic ? "Make private" : "Make public"}
          </Button>
        </GlassPanel>
      ) : null}

      <ConsultationTranscript messages={detail.consultation} />
    </div>
  );
}

function PortalActionButtons({
  analysisId,
  pdfUnlocked,
  hasReport,
}: {
  analysisId: string;
  pdfUnlocked: boolean;
  hasReport: boolean;
}) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Button
        href={`/dashboard/consultant?analysisId=${analysisId}`}
        size="sm"
        variant="outline"
      >
        <MessageSquare size={14} className="mr-1.5" /> Chat
      </Button>
      <Button
        href={`/dashboard/consultant?analysisId=${analysisId}#voice`}
        size="sm"
        variant="outline"
      >
        <Mic size={14} className="mr-1.5" /> Voice
      </Button>
      {hasReport && pdfUnlocked ? (
        <Button href={`/api/analysis/${analysisId}/pdf`} size="sm">
          <Download size={14} className="mr-1.5" /> Download PDF
        </Button>
      ) : (
        <Button size="sm" disabled>
          <Lock size={14} className="mr-1.5" /> PDF locked
        </Button>
      )}
    </div>
  );
}
