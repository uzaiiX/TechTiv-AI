"use client";

import { Bot, CheckCircle2 } from "lucide-react";
import type { ConsultationHistoryMessage } from "@/lib/dashboard/types";
import { averageScorecardScore } from "@/lib/dashboard/types";
import type { ReportV2 } from "@/lib/report-v2/types";
import { ServiceRequestDialog } from "@/components/analysis/service-request-dialog";
import { Button } from "@/components/ui/button";
import { GlassPanel } from "@/components/ui/glass-panel";
import { Badge } from "@/components/ui/badge";
import { formatDateTime, formatUsd } from "@/lib/format-display";
import { cn } from "@/lib/utils";

export type ReportAudience = "client" | "admin";

type Finding = ReportV2["findings"][number];
type Opportunity = ReportV2["opportunities"][number];

function totalWeeks(roadmap: ReportV2["roadmap"]): number {
  return roadmap.reduce((sum, phase) => sum + (phase.estimatedWeeks || 1), 0);
}

function severityRank(severity: Finding["severity"]): number {
  return { high: 0, medium: 1, low: 2 }[severity];
}

function countBySeverity(findings: Finding[]) {
  return findings.reduce(
    (acc, finding) => {
      acc[finding.severity] += 1;
      return acc;
    },
    { high: 0, medium: 0, low: 0 },
  );
}

function sortedFindings(findings: Finding[]) {
  return [...findings].sort(
    (a, b) => severityRank(a.severity) - severityRank(b.severity),
  );
}

function quickWins(
  findings: Finding[],
  opportunities: Opportunity[],
  limit = 5,
) {
  const fromFindings = sortedFindings(findings)
    .filter((f) => f.severity === "high")
    .map((f) => ({
      kind: "finding" as const,
      title: f.title,
      detail: f.summary,
      badge: "High priority",
    }));

  const fromOpps = [...opportunities]
    .filter((o) => o.impact === "high" && o.effort === "low")
    .map((o) => ({
      kind: "opportunity" as const,
      title: o.title,
      detail: o.outcome,
      badge: "High impact · low effort",
    }));

  return [...fromFindings, ...fromOpps].slice(0, limit);
}

function findingId(index: number): string {
  return `F-${String(index + 1).padStart(2, "0")}`;
}

function severityBadgeVariant(
  severity: Finding["severity"],
): "rose" | "violet" | "default" {
  if (severity === "high") return "rose";
  if (severity === "medium") return "violet";
  return "default";
}

const OPPORTUNITY_TYPE_LABEL: Record<
  ReportV2["opportunities"][number]["type"],
  string
> = {
  ai_opportunity: "AI Opportunities",
  automation_opportunity: "Automation Opportunities",
  ai_agent: "AI Agent Recommendations",
  chatbot_voice_ai: "Chatbot / Voice AI Recommendations",
  web_app_development: "Web/App Development Recommendations",
};

const OPPORTUNITY_TYPE_ORDER: Array<
  ReportV2["opportunities"][number]["type"]
> = [
  "ai_opportunity",
  "automation_opportunity",
  "ai_agent",
  "chatbot_voice_ai",
  "web_app_development",
];

export function ReportView({
  analysisId,
  domain,
  leadEmail,
  report,
  pdfUnlocked: _pdfUnlocked,
  audience = "client",
}: {
  analysisId: string;
  domain: string;
  leadEmail?: string | null;
  report: ReportV2;
  pdfUnlocked: boolean;
  audience?: ReportAudience;
}) {
  const modeledWeeks = report.pricing?.timelineWeeks ?? totalWeeks(report.roadmap);
  const currentTechStack = report.currentTechStack ?? [];
  const socialGrowth = report.socialGrowth ?? [];
  const recommendedServices = report.recommendedServices ?? [];
  const admin = audience === "admin";
  const overallScore = averageScorecardScore(report.scorecard);
  const severity = countBySeverity(report.findings);
  const rankedFindings = sortedFindings(report.findings);
  const findingIds = new Map(
    rankedFindings.map((finding, index) => [finding.title, findingId(index)]),
  );
  const topIssues = rankedFindings.slice(0, 5);
  const wins = quickWins(report.findings, report.opportunities);
  const topOpportunities = [...report.opportunities]
    .sort((a, b) => {
      const rank = { high: 0, medium: 1, low: 2 } as const;
      return rank[a.impact] - rank[b.impact];
    })
    .slice(0, 3);

  return (
    <>
      {admin ? (
        <p className="rounded-xl border border-brand-cyan/20 bg-brand-cyan/5 px-4 py-3 text-sm text-text-muted">
          This is the same blueprint the client sees. Use it to prep a call or
          reply with context.
        </p>
      ) : null}

      <GlassPanel className="overflow-hidden p-0">
        <div className="grid gap-0 lg:grid-cols-[minmax(0,220px)_1fr]">
          <div className="flex flex-col items-center justify-center gap-3 border-b border-border-subtle px-6 py-8 lg:border-b-0 lg:border-r">
            <p className="text-xs font-medium uppercase tracking-[0.14em] text-text-muted">
              Blueprint score
            </p>
            <div className="relative flex size-36 items-center justify-center">
              <ScoreRing score={overallScore ?? 0} />
              <div className="absolute inset-0 flex flex-col items-center justify-center">
                <span className="font-display text-4xl font-semibold text-text-primary">
                  {overallScore ?? "—"}
                </span>
                <span className="text-xs text-text-muted">/100</span>
              </div>
            </div>
            {report.coverage?.status ? (
              <p className="text-center text-xs text-text-muted">
                Coverage {report.coverage.status}
                {report.coverage.evidenceCount
                  ? ` · ${report.coverage.evidenceCount} evidence`
                  : ""}
              </p>
            ) : null}
          </div>

          <div className="flex flex-col justify-center gap-5 px-6 py-6 sm:px-8">
            <div>
              <p className="text-xs font-medium uppercase tracking-[0.14em] text-text-muted">
                Issue severity
              </p>
              <div className="mt-3 grid grid-cols-3 gap-3">
                <SeverityStat label="High" count={severity.high} tone="high" />
                <SeverityStat label="Medium" count={severity.medium} tone="medium" />
                <SeverityStat label="Low" count={severity.low} tone="low" />
              </div>
            </div>

            <div className="flex flex-wrap gap-x-6 gap-y-2 text-sm text-text-muted">
              {report.pricing ? (
                <span>
                  Investment{" "}
                  <span className="font-medium text-text-primary">
                    {formatUsd(report.pricing.range.lowUSD)}–
                    {formatUsd(report.pricing.range.highUSD)}
                  </span>
                </span>
              ) : (
                <span>
                  Fit{" "}
                  <span className="font-medium capitalize text-text-primary">
                    {report.businessProfile.teamSize}
                  </span>
                </span>
              )}
              <span>
                Timeline{" "}
                <span className="font-medium text-text-primary">
                  {modeledWeeks} week{modeledWeeks === 1 ? "" : "s"}
                </span>
              </span>
              <span>
                Findings{" "}
                <span className="font-medium text-text-primary">
                  {report.findings.length}
                </span>
              </span>
            </div>

            <p className="rounded-xl border border-brand-cyan/25 bg-brand-cyan/5 px-4 py-3 text-sm text-text-muted">
              <span className="font-medium text-text-primary">Next step: </span>
              Review the top issues below, then the quick wins and action plan.
            </p>
          </div>
        </div>
      </GlassPanel>

      <Section title="Top issues">
        {topIssues.length ? (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[520px] border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-border-subtle text-xs uppercase tracking-wide text-text-muted">
                  <th className="py-2 pr-3 font-medium">ID</th>
                  <th className="py-2 pr-3 font-medium">Severity</th>
                  <th className="py-2 pr-3 font-medium">Category</th>
                  <th className="py-2 font-medium">Issue</th>
                </tr>
              </thead>
              <tbody>
                {topIssues.map((finding) => {
                  const id = findingIds.get(finding.title) ?? "F-01";
                  return (
                    <tr
                      key={finding.title}
                      className="border-b border-border-subtle/70 last:border-0"
                    >
                      <td className="py-3 pr-3 font-mono text-xs text-brand-cyan">
                        <a
                          href={`#finding-${id}`}
                          className="text-brand-cyan no-underline hover:underline"
                        >
                          {id}
                        </a>
                      </td>
                      <td className="py-3 pr-3">
                        <Badge variant={severityBadgeVariant(finding.severity)}>
                          {finding.severity}
                        </Badge>
                      </td>
                      <td className="py-3 pr-3 capitalize text-text-muted">
                        {finding.category.replace(/_/g, " ")}
                      </td>
                      <td className="py-3">
                        <p className="font-medium text-text-primary">
                          {finding.title}
                        </p>
                        <p className="mt-1 line-clamp-2 text-text-muted">
                          {finding.summary}
                        </p>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="text-base text-text-muted">No issues listed.</p>
        )}
      </Section>

      <Section title="Executive summary">
        <p className="text-base leading-7 text-text-muted">
          {report.executiveSummary}
        </p>
        {topOpportunities.length ? (
          <div className="mt-5">
            <p className="text-sm font-medium uppercase tracking-wide text-text-muted">
              Top opportunities
            </p>
            <ol className="mt-3 list-decimal space-y-3 pl-5">
              {topOpportunities.map((item) => (
                <li key={item.title}>
                  <p className="text-base font-medium text-text-primary">
                    {item.title}
                  </p>
                  <p className="mt-1 text-sm text-text-muted">{item.outcome}</p>
                </li>
              ))}
            </ol>
          </div>
        ) : null}
      </Section>

      <Section title="Business scorecard">
        <div className="grid gap-3 sm:grid-cols-2">
          {report.scorecard.map((item) => (
            <div key={item.dimension} className="rounded-xl border border-border-subtle p-4">
              <div className="flex items-center justify-between">
                <p className="text-base font-medium text-text-primary">
                  {item.dimension}
                </p>
                <span className="font-display text-lg font-semibold text-brand-cyan">
                  {item.score}
                </span>
              </div>
              <div className="mt-2 h-1.5 rounded-full bg-bg-primary">
                <div
                  className="h-full rounded-full bg-brand-cyan"
                  style={{ width: `${item.score}%` }}
                />
              </div>
              <p className="mt-3 text-sm leading-relaxed text-text-muted">
                {item.rationale}
              </p>
            </div>
          ))}
        </div>
      </Section>

      <Section title="Problems we found">
        {rankedFindings.length ? (
          <div className="divide-y divide-border-subtle rounded-xl border border-border-subtle">
            {rankedFindings.map((finding, index) => {
              const id = findingId(index);
              return (
                <div
                  key={finding.title}
                  id={`finding-${id}`}
                  className="scroll-mt-24 px-4 py-4 sm:px-5"
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs text-brand-cyan">{id}</span>
                    <Badge variant={severityBadgeVariant(finding.severity)}>
                      {finding.severity}
                    </Badge>
                    <span className="text-sm capitalize text-text-muted">
                      {finding.category.replace(/_/g, " ")}
                    </span>
                  </div>
                  <p className="mt-2 text-base font-medium text-text-primary">
                    {finding.title}
                  </p>
                  <p className="mt-2 text-base leading-relaxed text-text-muted">
                    {finding.summary}
                  </p>
                </div>
              );
            })}
          </div>
        ) : (
          <p className="text-base text-text-muted">No findings for this run.</p>
        )}
      </Section>

      {report.competitors.length ? (
        <Section title={admin ? "How they compare" : "How you compare"}>
          <div className="grid gap-3 sm:grid-cols-2">
            {report.competitors.map((competitor) => (
              <div key={competitor.name} className="rounded-xl border border-border-subtle p-4">
                <div className="flex items-center gap-2">
                  <p className="text-base font-medium text-text-primary">
                    {competitor.name}
                  </p>
                  {competitor.verified ? (
                    <CheckCircle2 size={14} className="text-brand" />
                  ) : null}
                </div>
                <p className="mt-2 text-base text-text-muted">
                  {competitor.positioning}
                </p>
              </div>
            ))}
          </div>
        </Section>
      ) : null}

      {OPPORTUNITY_TYPE_ORDER.map((type) => {
        const items = report.opportunities.filter((item) => item.type === type);
        if (!items.length) return null;
        return (
          <Section key={type} title={OPPORTUNITY_TYPE_LABEL[type]}>
            <div className="space-y-3">
              {items.map((item) => (
                <div
                  key={item.title}
                  className="rounded-xl border border-border-subtle p-4"
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-base font-medium text-text-primary">
                      {item.title}
                    </p>
                    <Badge variant={item.impact === "high" ? "lime" : "default"}>
                      {item.impact} impact
                    </Badge>
                    <Badge variant="default">{item.effort} effort</Badge>
                  </div>
                  <p className="mt-2 text-base text-text-muted">{item.outcome}</p>
                  <p className="mt-2 text-sm text-text-muted">{item.workflow}</p>
                  {item.integrations.length ? (
                    <p className="mt-2 text-sm text-text-muted">
                      Integrations: {item.integrations.join(", ")}
                    </p>
                  ) : null}
                </div>
              ))}
            </div>
          </Section>
        );
      })}

      <Section title="Current technology stack">
        {currentTechStack.length ? (
          <div className="grid gap-3 sm:grid-cols-2">
            {currentTechStack.map((item) => (
              <div
                key={`${item.category}-${item.tool}`}
                className="rounded-xl border border-border-subtle p-4"
              >
                <p className="text-sm uppercase tracking-wide text-text-muted">
                  {item.category}
                </p>
                <p className="mt-1 text-base font-medium text-text-primary">
                  {item.tool}
                </p>
                <p className="mt-2 text-sm text-text-muted">{item.notes}</p>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-base text-text-muted">
            No current technology stack could be detected for this domain this
            run.
          </p>
        )}
      </Section>

      <Section title="Recommended technology stack">
        {report.stackArchitecture.length ? (
          <div className="space-y-3">
            {report.stackArchitecture.map((item) => (
              <div
                key={item.layer}
                className="rounded-xl border border-border-subtle p-4"
              >
                <p className="text-base font-medium text-text-primary">
                  {item.layer}
                </p>
                <p className="mt-1 text-base text-text-muted">
                  {item.recommendation}
                </p>
                <p className="mt-2 text-sm text-text-muted">{item.reason}</p>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-base text-text-muted">
            No recommended stack architecture was generated for this analysis.
          </p>
        )}
      </Section>

      {socialGrowth.length ? (
        <Section title="Social media / digital growth">
          <div className="space-y-3">
            {socialGrowth.map((item) => (
              <div
                key={item.platform}
                className="rounded-xl border border-border-subtle p-4"
              >
                <p className="text-base font-medium text-text-primary">
                  {item.platform}
                </p>
                <p className="mt-2 text-base text-text-muted">{item.finding}</p>
                <p className="mt-2 text-sm text-text-muted">
                  {item.recommendation}
                </p>
              </div>
            ))}
          </div>
        </Section>
      ) : null}

      {wins.length ? (
        <Section title="Quick wins">
          <div className="space-y-3">
            {wins.map((item, index) => (
              <div
                key={`${item.kind}-${item.title}`}
                className="flex gap-3 rounded-xl border border-border-subtle p-4"
              >
                <span className="font-display text-lg font-semibold text-brand-cyan">
                  {String(index + 1).padStart(2, "0")}
                </span>
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-base font-medium text-text-primary">
                      {item.title}
                    </p>
                    <Badge variant="lime">{item.badge}</Badge>
                  </div>
                  <p className="mt-2 text-sm text-text-muted">{item.detail}</p>
                </div>
              </div>
            ))}
          </div>
        </Section>
      ) : null}

      <Section title="Prioritized action plan">
        {report.roadmap.length ? (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[560px] border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-border-subtle text-xs uppercase tracking-wide text-text-muted">
                  <th className="py-2 pr-3 font-medium">#</th>
                  <th className="py-2 pr-3 font-medium">Phase</th>
                  <th className="py-2 pr-3 font-medium">Objective</th>
                  <th className="py-2 pr-3 font-medium">Weeks</th>
                  <th className="py-2 font-medium">Deliverables</th>
                </tr>
              </thead>
              <tbody>
                {report.roadmap.map((phase, index) => (
                  <tr
                    key={phase.phase}
                    className="border-b border-border-subtle/70 align-top last:border-0"
                  >
                    <td className="py-3 pr-3 font-mono text-xs text-brand-cyan">
                      {String(index + 1).padStart(2, "0")}
                    </td>
                    <td className="py-3 pr-3 font-medium text-text-primary">
                      {phase.phase}
                    </td>
                    <td className="py-3 pr-3 text-text-muted">{phase.objective}</td>
                    <td className="py-3 pr-3 text-text-primary">
                      {phase.estimatedWeeks}
                    </td>
                    <td className="py-3 text-text-muted">
                      {phase.deliverables.length
                        ? phase.deliverables.join(" · ")
                        : "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="text-base text-text-muted">
            No implementation roadmap was generated for this analysis.
          </p>
        )}
      </Section>

      <Section title="ROI / impact">
        {report.roi?.available && report.roi.scenarios ? (
          <div className="grid gap-3 sm:grid-cols-3">
            {Object.entries(report.roi.scenarios).map(([key, scenario]) => (
              <div key={key} className="rounded-xl border border-border-subtle p-4">
                <p className="text-sm uppercase tracking-wide text-text-muted">
                  {key}
                </p>
                <p className="mt-2 font-display text-xl font-semibold text-text-primary">
                  {formatUsd(scenario.annualBenefitUSD)}
                </p>
                <p className="mt-1 text-sm text-text-muted">
                  Payback in {scenario.paybackMonths} months
                </p>
              </div>
            ))}
          </div>
        ) : (
          <div>
            <p className="text-base text-text-muted">
              {report.roi?.note ??
                "ROI modeling needs a few more business inputs before we can project payback."}
            </p>
            {report.roi?.missingInputs?.length ? (
              <p className="mt-2 text-sm text-text-muted">
                Needed: {report.roi.missingInputs.join(", ")}
              </p>
            ) : null}
          </div>
        )}
      </Section>

      <Section title="Recommended TechTivAI services">
        {recommendedServices.length ? (
          <div className="space-y-4">
            {recommendedServices.map((item, index) => (
              <div
                key={item.service}
                className="rounded-xl border border-brand-cyan/25 bg-brand-cyan/5 p-4"
              >
                <div className="flex items-start gap-3">
                  <span className="font-display text-lg font-semibold text-brand-cyan">
                    {String(index + 1).padStart(2, "0")}
                  </span>
                  <div className="flex-1">
                    <p className="text-base font-semibold text-text-primary">
                      {item.service}
                    </p>
                    <p className="mt-1 text-sm text-text-muted">
                      <span className="font-medium text-text-primary">
                        Problem:{" "}
                      </span>
                      {item.problem}
                    </p>
                    <p className="mt-1 text-sm text-text-muted">
                      <span className="font-medium text-text-primary">Scope: </span>
                      {item.estimatedScope}
                    </p>
                    <p className="mt-1 text-sm text-text-muted">
                      <span className="font-medium text-text-primary">Stack: </span>
                      {item.techStack.join(", ")} ·{" "}
                      <span className="font-medium text-text-primary">
                        Timeline:{" "}
                      </span>
                      {item.estimatedTimelineWeeks} week
                      {item.estimatedTimelineWeeks === 1 ? "" : "s"}
                    </p>
                    {admin ? (
                      <p className="mt-3 text-xs text-text-muted">
                        If the client taps “{item.ctaLabel}”, the request appears
                        under Implementation.
                      </p>
                    ) : (
                      <ServiceRequestDialog
                        analysisId={analysisId}
                        domain={domain}
                        defaultEmail={leadEmail}
                        item={item}
                      />
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-base text-text-muted">
            No specific TechTivAI service recommendations were generated for this
            analysis.
          </p>
        )}
      </Section>

      <Section title="Worth knowing before you start">
        <div className="grid gap-5 md:grid-cols-3">
          <List title="Risks" items={report.risks} />
          <List title="Assumptions" items={report.assumptions} />
          <List title="Open questions" items={report.unknowns} />
        </div>
      </Section>

      <Section title="What next">
        <p className="text-base leading-7 text-text-muted">
          This blueprint is ready for action. Choose the path that fits your
          timeline.
        </p>
        <div className="mt-4 grid gap-4 md:grid-cols-2">
          <div className="rounded-xl border border-border-subtle p-4">
            <p className="text-base font-medium text-text-primary">
              Talk to a consultant
            </p>
            <p className="mt-2 text-sm text-text-muted">
              Walk through the opportunities and pick what to build first.
            </p>
            {!admin ? (
              <Button href="/dashboard/analyze" size="sm" className="mt-4">
                Open consultant
              </Button>
            ) : null}
          </div>
          <div className="rounded-xl border border-border-subtle p-4">
            <p className="text-base font-medium text-text-primary">
              Open a build request
            </p>
            <p className="mt-2 text-sm text-text-muted">
              Use a recommended TechTivAI service above to start implementation.
            </p>
            {!admin && recommendedServices.length ? (
              <p className="mt-4 text-sm text-brand-cyan">
                Use the request buttons in Recommended TechTivAI services.
              </p>
            ) : null}
          </div>
        </div>
      </Section>
    </>
  );
}

export function ConsultationTranscript({
  messages,
  audience = "client",
  title = "Conversation history",
  plain = false,
}: {
  messages: ConsultationHistoryMessage[];
  audience?: ReportAudience;
  title?: string;
  plain?: boolean;
}) {
  const userLabel = audience === "admin" ? "Client" : "You";

  const body =
    messages.length === 0 ? (
      <p className="text-base text-text-muted">
        No consultation messages were saved for this analysis yet.
      </p>
    ) : (
      <div className="space-y-3">
        {messages.map((message) => {
          const isUser = message.role === "user" || message.role === "human";
          return (
            <div
              key={message.id}
              className={cn(
                "rounded-xl border p-4",
                isUser
                  ? "border-brand-cyan/25 bg-brand-cyan/5"
                  : "border-border-subtle bg-bg-secondary/40",
              )}
            >
              <div className="flex items-center justify-between gap-3">
                <p className="flex items-center gap-2 text-sm font-semibold text-text-primary">
                  {!isUser ? <Bot size={14} /> : null}
                  {isUser ? userLabel : "TivAI Consultant"}
                </p>
                <p className="text-xs text-text-muted">
                  {formatDateTime(message.createdAt)}
                </p>
              </div>
              <p className="mt-2 whitespace-pre-wrap text-base leading-relaxed text-text-muted">
                {message.content}
              </p>
            </div>
          );
        })}
      </div>
    );

  if (plain) {
    return (
      <div>
        <h2 className="font-display text-lg font-semibold text-text-primary">
          {title}
        </h2>
        <div className="mt-4">{body}</div>
      </div>
    );
  }

  return <Section title={title}>{body}</Section>;
}

function ScoreRing({ score }: { score: number }) {
  const clamped = Math.max(0, Math.min(100, score));
  const r = 54;
  const c = 2 * Math.PI * r;
  const offset = c - (clamped / 100) * c;
  const tone =
    clamped >= 70
      ? "stroke-brand"
      : clamped >= 45
        ? "stroke-accent-violet"
        : "stroke-accent-rose";

  return (
    <svg viewBox="0 0 128 128" className="size-full -rotate-90" aria-hidden>
      <circle
        cx="64"
        cy="64"
        r={r}
        fill="none"
        className="stroke-border-subtle"
        strokeWidth="10"
      />
      <circle
        cx="64"
        cy="64"
        r={r}
        fill="none"
        className={tone}
        strokeWidth="10"
        strokeLinecap="round"
        strokeDasharray={c.toFixed(1)}
        strokeDashoffset={offset.toFixed(1)}
      />
    </svg>
  );
}

function SeverityStat({
  label,
  count,
  tone,
}: {
  label: string;
  count: number;
  tone: "high" | "medium" | "low";
}) {
  return (
    <div
      className={cn(
        "rounded-xl border px-3 py-3 text-center",
        tone === "high" && "border-accent-rose/30 bg-accent-rose/10",
        tone === "medium" && "border-accent-violet/30 bg-accent-violet/10",
        tone === "low" && "border-border-subtle bg-bg-secondary/40",
      )}
    >
      <p
        className={cn(
          "font-display text-2xl font-semibold",
          tone === "high" && "text-accent-rose",
          tone === "medium" && "text-accent-violet",
          tone === "low" && "text-text-primary",
        )}
      >
        {count}
      </p>
      <p className="mt-1 text-xs uppercase tracking-wide text-text-muted">
        {label}
      </p>
    </div>
  );
}

function Section({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <GlassPanel className="p-6">
      <h2 className="font-display text-xl font-semibold text-text-primary">
        {title}
      </h2>
      <div className="mt-4">{children}</div>
    </GlassPanel>
  );
}

function List({ title, items }: { title: string; items: string[] }) {
  return (
    <div>
      <p className="text-base font-medium text-text-primary">{title}</p>
      {items.length ? (
        <ul className="mt-2 list-disc space-y-1 pl-4 text-sm text-text-muted">
          {items.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
      ) : (
        <p className="mt-2 text-sm text-text-muted">None identified.</p>
      )}
    </div>
  );
}
