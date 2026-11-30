import type { BlueprintPayload, ReportV2Payload } from "./types.js";
import { logoDataUrl } from "./logo.js";

const OPPORTUNITY_TYPE_LABEL: Record<
  ReportV2Payload["opportunities"][number]["type"],
  string
> = {
  ai_opportunity: "AI opportunities",
  automation_opportunity: "Automation opportunities",
  ai_agent: "AI agent recommendations",
  chatbot_voice_ai: "Chatbot / voice AI",
  web_app_development: "Web / app development",
};

const OPPORTUNITY_TYPE_ORDER: Array<
  ReportV2Payload["opportunities"][number]["type"]
> = [
  "ai_opportunity",
  "automation_opportunity",
  "ai_agent",
  "chatbot_voice_ai",
  "web_app_development",
];

function esc(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function money(n: number): string {
  return `$${Math.round(n).toLocaleString("en-US")}`;
}

function averageScore(scorecard: ReportV2Payload["scorecard"]): number | null {
  if (!scorecard.length) return null;
  const total = scorecard.reduce((sum, item) => sum + item.score, 0);
  return Math.round(total / scorecard.length);
}

function totalWeeks(roadmap: ReportV2Payload["roadmap"]): number {
  return roadmap.reduce((sum, phase) => sum + (phase.estimatedWeeks || 1), 0);
}

function scoreTone(score: number): string {
  if (score >= 70) return "good";
  if (score >= 45) return "mid";
  return "low";
}

function publicLinkLabel(url: string): { href: string; label: string } {
  try {
    const parsed = new URL(url);
    const isLocal =
      parsed.hostname === "localhost" || parsed.hostname === "127.0.0.1";
    if (isLocal) {
      return { href: url, label: "Open in your TechTivAI portal" };
    }
    return { href: url, label: url.replace(/^https?:\/\//, "") };
  } catch {
    return { href: url, label: url };
  }
}

function scoreRing(score: number): string {
  const r = 42;
  const c = 2 * Math.PI * r;
  const offset = c - (Math.max(0, Math.min(100, score)) / 100) * c;
  const tone = scoreTone(score);
  return `
    <div class="ring">
      <svg viewBox="0 0 100 100" aria-hidden="true">
        <circle class="ring-track" cx="50" cy="50" r="${r}" />
        <circle class="ring-fill tone-${tone}" cx="50" cy="50" r="${r}"
          stroke-dasharray="${c.toFixed(1)}" stroke-dashoffset="${offset.toFixed(1)}" />
      </svg>
      <div class="ring-label">
        <strong>${score}</strong>
        <span>/100</span>
      </div>
    </div>`;
}

function scoreBar(score: number): string {
  const clamped = Math.max(0, Math.min(100, score));
  return `
    <div class="meter">
      <div class="meter-track"><div class="meter-fill tone-${scoreTone(clamped)}" style="width:${clamped}%"></div></div>
      <span class="meter-num">${clamped}</span>
    </div>`;
}

function bullets(items: string[]): string {
  if (!items.length) return `<p class="empty">None identified.</p>`;
  return `<ul class="bullets">${items.map((item) => `<li>${esc(item)}</li>`).join("")}</ul>`;
}

export function buildBlueprintHtml(payload: BlueprintPayload): string {
  const { report, domain, analysisId, appBaseUrl, generatedAt, leadEmail } =
    payload;
  const logo = logoDataUrl();
  const avg = averageScore(report.scorecard);
  const modeledWeeks =
    report.pricing?.timelineWeeks ?? totalWeeks(report.roadmap);
  const currentTechStack = report.currentTechStack ?? [];
  const socialGrowth = report.socialGrowth ?? [];
  const recommendedServices = report.recommendedServices ?? [];
  const topFindings = report.findings.slice(0, 3);
  const topOpportunities = [...report.opportunities]
    .sort((a, b) => {
      const rank = { high: 0, medium: 1, low: 2 } as const;
      return rank[a.impact] - rank[b.impact];
    })
    .slice(0, 3);
  const liveReportUrl = `${appBaseUrl.replace(/\/$/, "")}/reports/${analysisId}`;
  const consultantUrl = `${appBaseUrl.replace(/\/$/, "")}/dashboard/analyze`;
  const liveLink = publicLinkLabel(liveReportUrl);
  const consultantLink = publicLinkLabel(consultantUrl);
  const dateLabel = new Date(generatedAt).toLocaleDateString("en-US", {
    year: "numeric",
    month: "long",
    day: "numeric",
  });
  const shortId = analysisId.slice(0, 8);
  const investment = report.pricing
    ? `${money(report.pricing.range.lowUSD)}–${money(report.pricing.range.highUSD)}`
    : "Scoped after call";

  const opportunityBlocks = OPPORTUNITY_TYPE_ORDER.map((type) => {
    const items = report.opportunities.filter((item) => item.type === type);
    if (!items.length) return "";
    return `
      <section class="block">
        <div class="section-head">
          <p class="eyebrow">Opportunities</p>
          <h2>${esc(OPPORTUNITY_TYPE_LABEL[type])}</h2>
        </div>
        <div class="stack">
          ${items
            .map(
              (item, index) => `
            <article class="finding-card">
              <div class="finding-top">
                <span class="index">${String(index + 1).padStart(2, "0")}</span>
                <div>
                  <h3>${esc(item.title)}</h3>
                  <div class="chip-row">
                    <span class="chip chip-${item.impact}">${esc(item.impact)} impact</span>
                    <span class="chip">${esc(item.effort)} effort</span>
                  </div>
                </div>
              </div>
              <p>${esc(item.outcome)}</p>
              <p class="subtle">${esc(item.workflow)}</p>
              ${
                item.integrations.length
                  ? `<p class="meta">Integrations · ${esc(item.integrations.join(", "))}</p>`
                  : ""
              }
            </article>`,
            )
            .join("")}
        </div>
      </section>`;
  }).join("");

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>TechTivAI Blueprint — ${esc(domain)}</title>
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="https://fonts.googleapis.com/css2?family=Manrope:wght@500;600;700;800&family=Noto+Sans:wght@400;500;600;700&family=Noto+Sans+Arabic:wght@400;700&display=swap" rel="stylesheet" />
  <style>
    /* Content pages: reserved top + bottom so text never hits the edge or footer.
       Cover page (:first): full-bleed, no footer. */
    @page {
      size: A4;
      margin: 16mm 0 18mm 0;

      @bottom-left {
        content: "TechTivAI · Blueprint · ${esc(shortId)}";
        font: 700 10pt Manrope, "Noto Sans", sans-serif;
        color: #0a2a1a;
        vertical-align: middle;
        padding-left: 16mm;
      }
      @bottom-right {
        content: counter(page) " / " counter(pages);
        font: 700 10pt Manrope, "Noto Sans", sans-serif;
        color: #0a2a1a;
        vertical-align: middle;
        padding-right: 16mm;
      }
    }
    @page :first {
      margin: 0;
      @bottom-left { content: none; }
      @bottom-right { content: none; }
    }
    :root {
      /* Match TechTivAI website tokens */
      --lime: #c6ff00;
      --cyan: #3de8ff;
      --bg: #030d06;
      --bg-2: #020b0e;
      --surface: #061209;
      --ink: #0a2a1a;
      --muted: #2a6e52;
      --line: rgba(61, 232, 255, 0.18);
      --soft: #eefcf4;
      --panel: #ffffff;
      --cyan-deep: #006e8a;
      --good: #2f9e6b;
      --mid: #c4891b;
      --low: #c44747;
      --chip: #e8f7ef;
      --text-light: #e8fff5;
      --muted-light: #4a8a72;
    }
    * { box-sizing: border-box; }
    html, body {
      margin: 0;
      padding: 0;
      width: 210mm;
      color: var(--ink);
      background: #fff;
      font-family: "Noto Sans", "Noto Sans Arabic", "Segoe UI", sans-serif;
      font-size: 10.25pt;
      line-height: 1.5;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }
    h1, h2, h3, .display {
      font-family: Manrope, "Noto Sans", sans-serif;
      letter-spacing: -0.02em;
      line-height: 1.15;
      margin: 0;
    }
    h1 { font-size: 28pt; font-weight: 800; }
    h2 { font-size: 16pt; font-weight: 700; color: var(--ink); }
    h3 { font-size: 11.5pt; font-weight: 700; }
    p { margin: 0 0 0.55rem; }
    a { color: var(--cyan-deep); text-decoration: none; }
    .subtle { color: var(--muted); }
    .meta { color: var(--muted); font-size: 9pt; }
    .empty { color: var(--muted); font-style: italic; }
    .eyebrow {
      margin: 0 0 0.25rem;
      color: var(--cyan-deep);
      font-size: 8.5pt;
      font-weight: 700;
      letter-spacing: 0.08em;
      text-transform: uppercase;
    }
    .sheet {
      padding: 0 16mm 2mm;
      background: #fff;
    }
    .cover {
      /* Exact A4 cover — full bleed on :first (margin: 0). No negative margins. */
      width: 210mm;
      height: 297mm;
      min-height: 297mm;
      max-height: 297mm;
      margin: 0;
      padding: 18mm 16mm 16mm;
      overflow: hidden;
      background:
        radial-gradient(ellipse at 88% 8%, rgba(61,232,255,0.16), transparent 42%),
        radial-gradient(ellipse at 12% 92%, rgba(198,255,0,0.10), transparent 40%),
        linear-gradient(165deg, var(--bg) 0%, #04140c 48%, var(--bg-2) 100%);
      color: var(--text-light);
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      page-break-after: always;
      break-after: page;
    }
    .cover .brand {
      display: flex;
      align-items: center;
      gap: 14px;
    }
    .cover .brand img {
      width: 58px;
      height: 58px;
      object-fit: contain;
      background: transparent;
      border-radius: 0;
      display: block;
      /* Drop any leftover black matte from the icon asset on the dark cover. */
      mix-blend-mode: screen;
    }
    .cover .brand-name {
      font-family: Manrope, sans-serif;
      font-size: 15pt;
      font-weight: 800;
      color: var(--text-light);
    }
    .cover .brand-name span { color: var(--cyan); }
    .cover .brand-sub { color: var(--muted-light); font-size: 9.5pt; }
    .cover-kicker {
      margin-top: 36px;
      display: inline-block;
      padding: 6px 12px;
      border: 1px solid rgba(198,255,0,0.35);
      border-radius: 999px;
      background: rgba(198,255,0,0.06);
      color: var(--lime);
      font-size: 8.5pt;
      font-weight: 700;
      letter-spacing: 0.08em;
      text-transform: uppercase;
    }
    .cover h1 { margin-top: 14px; font-size: 34pt; max-width: 92%; color: #fff; }
    .cover-lede {
      margin-top: 12px;
      max-width: 92%;
      color: rgba(232,255,245,0.78);
      font-size: 11pt;
    }
    .cover-meta {
      margin-top: 18px;
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      gap: 10px;
      max-width: 94%;
    }
    .cover-meta div {
      padding: 11px 12px;
      border-radius: 14px;
      background: rgba(6,18,9,0.72);
      border: 1px solid rgba(61,232,255,0.14);
    }
    .cover-meta span {
      display: block;
      color: var(--muted-light);
      font-size: 8pt;
      text-transform: uppercase;
      letter-spacing: 0.06em;
      margin-bottom: 4px;
    }
    .cover-meta strong { font-size: 10pt; font-weight: 600; word-break: break-word; color: var(--text-light); }
    .hero-panel {
      margin-top: 26px;
      display: grid;
      grid-template-columns: 140px 1fr;
      gap: 18px;
      padding: 16px;
      border-radius: 20px;
      background: rgba(6,18,9,0.7);
      border: 1px solid rgba(61,232,255,0.16);
      box-shadow: 0 0 40px rgba(61,232,255,0.06);
    }
    .kpi-grid {
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      gap: 10px;
    }
    .kpi {
      padding: 12px;
      border-radius: 14px;
      background: rgba(198,255,0,0.04);
      border: 1px solid rgba(61,232,255,0.12);
    }
    .kpi label {
      display: block;
      color: var(--cyan);
      font-size: 8pt;
      text-transform: uppercase;
      letter-spacing: 0.06em;
      margin-bottom: 6px;
    }
    .kpi strong { font-family: Manrope, sans-serif; font-size: 13.5pt; font-weight: 700; color: var(--lime); }
    .kpi p { margin: 4px 0 0; color: rgba(232,255,245,0.62); font-size: 8.5pt; }
    .cover-foot {
      display: flex;
      justify-content: space-between;
      gap: 16px;
      padding-top: 14px;
      border-top: 1px solid rgba(61,232,255,0.14);
      color: var(--muted-light);
      font-size: 9pt;
    }
    .ring {
      position: relative;
      width: 118px;
      height: 118px;
      margin: 0 auto;
    }
    .ring svg { width: 118px; height: 118px; transform: rotate(-90deg); }
    .ring-track, .ring-fill {
      fill: none;
      stroke-width: 9;
    }
    .ring-track { stroke: rgba(61,232,255,0.16); }
    .ring-fill { stroke-linecap: round; }
    .ring-fill.tone-good { stroke: var(--lime); }
    .ring-fill.tone-mid { stroke: #e0b14a; }
    .ring-fill.tone-low { stroke: #ef6d6d; }
    .ring-label {
      position: absolute;
      inset: 0;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      transform: rotate(0deg);
    }
    .ring-label strong {
      font-family: Manrope, sans-serif;
      font-size: 26pt;
      font-weight: 800;
      line-height: 1;
      color: var(--lime);
    }
    .ring-label span { color: var(--cyan); font-size: 8.5pt; }

    .toc {
      page-break-after: always;
      padding-top: 4mm;
    }
    .toc-grid {
      margin-top: 14px;
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 8px 28px;
    }
    .toc-item {
      display: flex;
      align-items: baseline;
      gap: 8px;
      padding: 8px 0;
      border-bottom: 1px dotted var(--line);
      font-size: 10pt;
    }
    .toc-item .n {
      color: var(--cyan-deep);
      font-family: Manrope, sans-serif;
      font-weight: 700;
      min-width: 1.4rem;
    }

    .block {
      margin: 0 0 8mm;
      break-inside: avoid;
      page-break-inside: avoid;
    }
    .block.allow-break {
      break-inside: auto;
      page-break-inside: auto;
    }
    .finding-card,
    .service,
    .know-card,
    .card,
    .phase,
    .cta,
    table.data,
    tr {
      break-inside: avoid;
      page-break-inside: avoid;
    }
    .section-head { margin-bottom: 10px; }
    .section-head h2 { padding-bottom: 6px; border-bottom: 2px solid var(--cyan-deep); display: inline-block; min-width: 40%; }

    .summary-grid {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 12px;
      margin-top: 12px;
      break-inside: avoid;
      page-break-inside: avoid;
    }
    .card {
      background: var(--soft);
      border: 1px solid var(--line);
      border-radius: 14px;
      padding: 14px;
    }
    .card h3 { margin-bottom: 8px; }
    .next-banner {
      margin-top: 14px;
      padding: 12px 14px;
      border-radius: 12px;
      background: linear-gradient(90deg, #e7f6fb, #f7fbfd);
      border: 1px solid #c6e6f0;
      border-left: 4px solid var(--cyan);
      color: var(--muted);
      font-size: 9.5pt;
    }
    .next-banner strong { color: var(--ink); }

    .stack { display: grid; gap: 10px; }
    .finding-card {
      border: 1px solid var(--line);
      border-radius: 14px;
      padding: 12px 14px;
      background: #fff;
      break-inside: avoid;
    }
    .finding-card.sev-high { border-left: 4px solid var(--low); }
    .finding-card.sev-medium { border-left: 4px solid var(--mid); }
    .finding-card.sev-low { border-left: 4px solid var(--good); }
    .finding-top {
      display: grid;
      grid-template-columns: 34px 1fr;
      gap: 10px;
      margin-bottom: 6px;
    }
    .index {
      width: 34px;
      height: 34px;
      border-radius: 10px;
      display: flex;
      align-items: center;
      justify-content: center;
      background: var(--chip);
      color: var(--cyan-deep);
      font-family: Manrope, sans-serif;
      font-weight: 800;
      font-size: 10pt;
    }
    .chip-row { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 6px; }
    .chip {
      display: inline-block;
      padding: 2px 8px;
      border-radius: 999px;
      background: var(--soft);
      border: 1px solid var(--line);
      font-size: 8pt;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.03em;
      color: var(--muted);
    }
    .chip-high { background: #fdecec; border-color: #f3c2c2; color: #9d2f2f; }
    .chip-medium { background: #fff4df; border-color: #f0d49a; color: #8a5d0b; }
    .chip-low { background: #e8f7ef; border-color: #b7e0c8; color: #1f7a4d; }

    table.data {
      width: 100%;
      border-collapse: separate;
      border-spacing: 0;
      margin-top: 8px;
      font-size: 9.25pt;
      overflow: hidden;
      border: 1px solid var(--line);
      border-radius: 12px;
    }
    table.data th, table.data td {
      padding: 9px 10px;
      text-align: left;
      vertical-align: top;
      border-bottom: 1px solid var(--line);
    }
    table.data th {
      background: #eaf4f8;
      color: var(--ink);
      font-weight: 700;
      font-size: 8.5pt;
      text-transform: uppercase;
      letter-spacing: 0.04em;
    }
    table.data tr:nth-child(even) td { background: #fafcfd; }
    table.data tr:last-child td { border-bottom: 0; }

    .meter {
      display: flex;
      align-items: center;
      gap: 8px;
      min-width: 120px;
    }
    .meter-track {
      flex: 1;
      height: 8px;
      border-radius: 999px;
      background: #e5edf2;
      overflow: hidden;
    }
    .meter-fill { height: 100%; border-radius: 999px; }
    .meter-fill.tone-good { background: var(--good); }
    .meter-fill.tone-mid { background: var(--mid); }
    .meter-fill.tone-low { background: var(--low); }
    .meter-num { font-family: Manrope, sans-serif; font-weight: 800; min-width: 1.8rem; }

    .phase {
      display: grid;
      grid-template-columns: 88px 1fr;
      gap: 12px;
      padding: 12px 0;
      border-bottom: 1px solid var(--line);
      break-inside: avoid;
    }
    .phase:last-child { border-bottom: 0; }
    .phase-week {
      background: var(--bg);
      color: var(--text-light);
      border-radius: 12px;
      padding: 10px 8px;
      text-align: center;
      border: 1px solid rgba(61,232,255,0.2);
    }
    .phase-week strong {
      display: block;
      font-family: Manrope, sans-serif;
      font-size: 14pt;
      font-weight: 800;
    }
    .phase-week span { font-size: 8pt; color: rgba(255,255,255,0.7); }
    .service {
      border: 1px solid #c9e7f0;
      background: linear-gradient(180deg, #f4fbfd 0%, #fff 100%);
      border-radius: 14px;
      padding: 14px;
      break-inside: avoid;
    }
    .service .num {
      color: var(--cyan-deep);
      font-family: Manrope, sans-serif;
      font-weight: 800;
      font-size: 12pt;
    }
    .know-grid {
      display: grid;
      grid-template-columns: 1fr;
      gap: 10px;
    }
    .know-card {
      border: 1px solid var(--line);
      border-radius: 12px;
      padding: 12px 14px;
      background: var(--soft);
      break-inside: avoid;
    }
    .bullets { margin: 0.25rem 0 0; padding-left: 1.1rem; }
    .bullets li { margin-bottom: 0.25rem; }
    .cta-grid {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 12px;
      margin-top: 12px;
    }
    .cta {
      border-radius: 14px;
      padding: 16px;
      background: var(--bg);
      color: var(--text-light);
      border: 1px solid rgba(61,232,255,0.18);
    }
    .cta.alt {
      background: #fff;
      color: var(--ink);
      border: 1px solid var(--line);
    }
    .cta h3 { margin-bottom: 6px; }
    .cta p { color: inherit; opacity: 0.8; }
    .cta a { color: #7fd0e6; font-weight: 600; }
    .cta.alt a { color: var(--cyan-deep); }
    .doc-id {
      margin-top: 14px;
      padding: 10px 12px;
      border-radius: 10px;
      background: var(--soft);
      border: 1px solid var(--line);
      color: var(--muted);
      font-size: 8.5pt;
    }
    .lead { font-size: 10.75pt; color: var(--muted); }
    ol.ranked { margin: 0; padding-left: 1.15rem; }
    ol.ranked li { margin-bottom: 0.55rem; }
    ol.ranked strong { display: block; color: var(--ink); margin-bottom: 2px; }
  </style>
</head>
<body>
  <section class="cover">
    <div>
      <div class="brand">
        <img src="${logo}" alt="TechTivAI" />
        <div>
          <div class="brand-name">techtiv<span>AI</span></div>
          <div class="brand-sub">AI analyzes · opportunities · solutions</div>
        </div>
      </div>
      <div class="cover-kicker">Confidential client report</div>
      <h1>${esc(domain)}</h1>
      <p class="cover-lede">${esc(report.businessProfile.summary || report.executiveSummary.slice(0, 220))}</p>
      <div class="cover-meta">
        <div><span>Prepared for</span><strong>${esc(leadEmail || "Client")}</strong></div>
        <div><span>Generated</span><strong>${esc(dateLabel)}</strong></div>
        <div><span>Document</span><strong>Blueprint · ${esc(shortId)}</strong></div>
      </div>
      <div class="hero-panel">
        ${avg == null ? `<div></div>` : scoreRing(avg)}
        <div class="kpi-grid">
          <div class="kpi">
            <label>Industry</label>
            <strong>${esc(report.businessProfile.industry)}</strong>
            <p>${esc(report.businessProfile.teamSize)} · ${esc(report.businessProfile.operatingModel)}</p>
          </div>
          <div class="kpi">
            <label>Coverage</label>
            <strong>${esc(report.coverage.status)}</strong>
            <p>${report.coverage.evidenceCount} evidence points</p>
          </div>
          <div class="kpi">
            <label>Timeline</label>
            <strong>${modeledWeeks} weeks</strong>
            <p>${report.roadmap.length} implementation phases</p>
          </div>
          <div class="kpi">
            <label>Investment</label>
            <strong>${esc(investment)}</strong>
            <p>${report.confidence.level} confidence</p>
          </div>
          <div class="kpi">
            <label>Problems</label>
            <strong>${report.findings.length}</strong>
            <p>${report.findings.filter((f) => f.severity === "high").length} high priority</p>
          </div>
          <div class="kpi">
            <label>Opportunities</label>
            <strong>${report.opportunities.length}</strong>
            <p>${topOpportunities.length} highlighted next</p>
          </div>
        </div>
      </div>
    </div>
    <div class="cover-foot">
      <span>Live report · ${esc(liveLink.label)}</span>
      <span>techtivai.com</span>
    </div>
  </section>

  <div class="sheet">
    <section class="toc">
      <div class="section-head">
        <p class="eyebrow">Overview</p>
        <h2>Contents</h2>
      </div>
      <div class="toc-grid">
        ${[
          "Executive summary",
          "Business scorecard",
          "Problems we found",
          report.competitors.length ? "How you compare" : null,
          ...OPPORTUNITY_TYPE_ORDER.map((type) =>
            report.opportunities.some((o) => o.type === type)
              ? OPPORTUNITY_TYPE_LABEL[type]
              : null,
          ),
          "Current technology stack",
          "Recommended technology stack",
          socialGrowth.length ? "Social media / digital growth" : null,
          "Implementation roadmap",
          "ROI / impact",
          "Recommended TechTivAI services",
          "Worth knowing",
          "What next",
        ]
          .filter(Boolean)
          .map(
            (item, index) => `
          <div class="toc-item">
            <span class="n">${String(index + 1).padStart(2, "0")}</span>
            <span>${esc(item as string)}</span>
          </div>`,
          )
          .join("")}
      </div>
    </section>

    <section class="block allow-break">
      <div class="section-head">
        <p class="eyebrow">Start here</p>
        <h2>Executive summary</h2>
      </div>
      <p class="lead">${esc(report.executiveSummary)}</p>
      <div class="summary-grid">
        <div class="card">
          <h3>Top problems</h3>
          ${
            topFindings.length
              ? `<ol class="ranked">${topFindings
                  .map(
                    (f) =>
                      `<li><strong>${esc(f.title)}</strong><span class="subtle">${esc(f.summary)}</span></li>`,
                  )
                  .join("")}</ol>`
              : `<p class="empty">No priority problems listed.</p>`
          }
        </div>
        <div class="card">
          <h3>Top opportunities</h3>
          ${
            topOpportunities.length
              ? `<ol class="ranked">${topOpportunities
                  .map(
                    (o) =>
                      `<li><strong>${esc(o.title)}</strong><span class="subtle">${esc(o.outcome)}</span></li>`,
                  )
                  .join("")}</ol>`
              : `<p class="empty">No opportunities listed.</p>`
          }
        </div>
      </div>
      <div class="next-banner">
        <strong>Next step:</strong> Review the recommended TechTivAI services, then talk with a consultant or open a build request from your portal.
      </div>
    </section>

    <section class="block allow-break">
      <div class="section-head">
        <p class="eyebrow">Diagnostics</p>
        <h2>Business scorecard</h2>
      </div>
      <table class="data">
        <thead>
          <tr><th style="width:22%">Dimension</th><th style="width:28%">Score</th><th>Rationale</th></tr>
        </thead>
        <tbody>
          ${report.scorecard
            .map(
              (item) => `
            <tr>
              <td><strong>${esc(item.dimension)}</strong></td>
              <td>${scoreBar(item.score)}</td>
              <td class="subtle">${esc(item.rationale)}</td>
            </tr>`,
            )
            .join("")}
        </tbody>
      </table>
    </section>

    <section class="block allow-break">
      <div class="section-head">
        <p class="eyebrow">Findings</p>
        <h2>Problems we found</h2>
      </div>
      <div class="stack">
        ${report.findings
          .map(
            (finding, index) => `
          <article class="finding-card sev-${finding.severity}">
            <div class="finding-top">
              <span class="index">${String(index + 1).padStart(2, "0")}</span>
              <div>
                <h3>${esc(finding.title)}</h3>
                <div class="chip-row">
                  <span class="chip chip-${finding.severity}">${esc(finding.severity)}</span>
                  <span class="chip">${esc(finding.category.replace(/_/g, " "))}</span>
                </div>
              </div>
            </div>
            <p class="subtle">${esc(finding.summary)}</p>
          </article>`,
          )
          .join("")}
      </div>
    </section>

    ${
      report.competitors.length
        ? `<section class="block">
      <div class="section-head">
        <p class="eyebrow">Market</p>
        <h2>How you compare</h2>
      </div>
      <table class="data">
        <thead><tr><th>Competitor</th><th>Positioning</th><th style="width:12%">Verified</th></tr></thead>
        <tbody>
          ${report.competitors
            .map(
              (c) => `
            <tr>
              <td><strong>${esc(c.name)}</strong></td>
              <td class="subtle">${esc(c.positioning)}</td>
              <td>${c.verified ? "Yes" : "No"}</td>
            </tr>`,
            )
            .join("")}
        </tbody>
      </table>
    </section>`
        : ""
    }

    ${opportunityBlocks}

    <section class="block">
      <div class="section-head">
        <p class="eyebrow">Stack</p>
        <h2>Current technology stack</h2>
      </div>
      ${
        currentTechStack.length
          ? `<table class="data">
        <thead><tr><th>Category</th><th>Tool</th><th>Notes</th></tr></thead>
        <tbody>
          ${currentTechStack
            .map(
              (item) => `
            <tr>
              <td>${esc(item.category)}</td>
              <td><strong>${esc(item.tool)}</strong></td>
              <td class="subtle">${esc(item.notes)}</td>
            </tr>`,
            )
            .join("")}
        </tbody>
      </table>`
          : `<p class="empty">No current technology stack could be detected for this domain this run.</p>`
      }
    </section>

    <section class="block">
      <div class="section-head">
        <p class="eyebrow">Stack</p>
        <h2>Recommended technology stack</h2>
      </div>
      ${
        report.stackArchitecture.length
          ? `<table class="data">
        <thead><tr><th>Layer</th><th>Recommendation</th><th>Reason</th></tr></thead>
        <tbody>
          ${report.stackArchitecture
            .map(
              (item) => `
            <tr>
              <td><strong>${esc(item.layer)}</strong></td>
              <td>${esc(item.recommendation)}</td>
              <td class="subtle">${esc(item.reason)}</td>
            </tr>`,
            )
            .join("")}
        </tbody>
      </table>`
          : `<p class="empty">No recommended stack architecture was generated for this analysis.</p>`
      }
    </section>

    ${
      socialGrowth.length
        ? `<section class="block allow-break">
      <div class="section-head">
        <p class="eyebrow">Growth</p>
        <h2>Social media / digital growth</h2>
      </div>
      <div class="stack">
        ${socialGrowth
          .map(
            (item) => `
          <article class="finding-card">
            <h3>${esc(item.platform)}</h3>
            <p class="subtle">${esc(item.finding)}</p>
            <p><strong>Recommendation:</strong> ${esc(item.recommendation)}</p>
          </article>`,
          )
          .join("")}
      </div>
    </section>`
        : ""
    }

    <section class="block allow-break">
      <div class="section-head">
        <p class="eyebrow">Plan</p>
        <h2>Implementation roadmap</h2>
      </div>
      ${report.roadmap
        .map((phase) => {
          const weeks = phase.estimatedWeeks || 1;
          return `
        <div class="phase">
          <div class="phase-week">
            <strong>${weeks}</strong>
            <span>week${weeks === 1 ? "" : "s"}</span>
          </div>
          <div>
            <h3>${esc(phase.phase)}</h3>
            <p class="subtle">${esc(phase.objective)}</p>
            ${
              phase.deliverables.length
                ? `<p class="meta">Deliverables · ${esc(phase.deliverables.join(" · "))}</p>`
                : ""
            }
          </div>
        </div>`;
        })
        .join("")}
    </section>

    <section class="block">
      <div class="section-head">
        <p class="eyebrow">Impact</p>
        <h2>ROI / impact</h2>
      </div>
      ${
        report.roi?.available && report.roi.scenarios
          ? `<div class="summary-grid">
          ${Object.entries(report.roi.scenarios)
            .map(
              ([key, scenario]) => `
            <div class="card">
              <p class="eyebrow">${esc(key)}</p>
              <h3>${money(scenario.annualBenefitUSD)}</h3>
              <p class="subtle">Payback in ${scenario.paybackMonths} months</p>
            </div>`,
            )
            .join("")}
        </div>`
          : `<p class="subtle">${esc(
              report.roi?.note ??
                "ROI modeling needs a few more business inputs before we can project payback.",
            )}</p>
          ${
            report.roi?.missingInputs?.length
              ? `<p class="meta">Needed · ${esc(report.roi.missingInputs.join(", "))}</p>`
              : ""
          }`
      }
      ${
        report.pricing
          ? `<table class="data" style="margin-top:12px">
            <thead><tr><th>Investment line</th><th style="width:24%">Amount</th></tr></thead>
            <tbody>
              ${report.pricing.lineItems
                .map(
                  (item) =>
                    `<tr><td>${esc(item.label)}</td><td><strong>${money(item.amountUSD)}</strong></td></tr>`,
                )
                .join("")}
              <tr>
                <td><strong>Range</strong></td>
                <td><strong>${money(report.pricing.range.lowUSD)}–${money(report.pricing.range.highUSD)}</strong></td>
              </tr>
            </tbody>
          </table>`
          : ""
      }
    </section>

    <section class="block allow-break">
      <div class="section-head">
        <p class="eyebrow">Engage</p>
        <h2>Recommended TechTivAI services</h2>
      </div>
      <div class="stack">
        ${
          recommendedServices.length
            ? recommendedServices
                .map(
                  (item, index) => `
          <article class="service">
            <div class="num">${String(index + 1).padStart(2, "0")}</div>
            <h3>${esc(item.service)}</h3>
            <p><strong>Problem:</strong> ${esc(item.problem)}</p>
            <p class="subtle"><strong>Scope:</strong> ${esc(item.estimatedScope)}</p>
            <p class="meta">Stack · ${esc(item.techStack.join(", "))} · Timeline · ${item.estimatedTimelineWeeks} week${item.estimatedTimelineWeeks === 1 ? "" : "s"}</p>
            <p><strong>${esc(item.ctaLabel)}</strong></p>
          </article>`,
                )
                .join("")
            : `<p class="empty">No specific TechTivAI service recommendations were generated for this analysis.</p>`
        }
      </div>
    </section>

    <section class="block">
      <div class="section-head">
        <p class="eyebrow">Caveats</p>
        <h2>Worth knowing before you start</h2>
      </div>
      <div class="know-grid">
        <div class="know-card"><h3>Risks</h3>${bullets(report.risks)}</div>
        <div class="know-card"><h3>Assumptions</h3>${bullets(report.assumptions)}</div>
        <div class="know-card"><h3>Open questions</h3>${bullets(report.unknowns)}</div>
      </div>
    </section>

    <section class="block">
      <div class="section-head">
        <p class="eyebrow">Close</p>
        <h2>What next</h2>
      </div>
      <p class="lead">This blueprint is ready for action. Choose the path that fits your timeline.</p>
      <div class="cta-grid">
        <div class="cta">
          <h3>Talk to a consultant</h3>
          <p>Walk through the opportunities and pick what to build first.</p>
          <p><a href="${esc(consultantLink.href)}">${esc(consultantLink.label)}</a></p>
        </div>
        <div class="cta alt">
          <h3>Open a build request</h3>
          <p>From the live report, request a recommended TechTivAI service.</p>
          <p><a href="${esc(liveLink.href)}">${esc(liveLink.label)}</a></p>
        </div>
      </div>
      <div class="doc-id">
        Document ID ${esc(analysisId)} · Generated ${esc(dateLabel)} · TechTivAI
      </div>
    </section>
  </div>
</body>
</html>`;
}
