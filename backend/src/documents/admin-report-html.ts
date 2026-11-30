import { logoDataUrl } from "./logo.js";
import type { AdminReportPayload } from "./types.js";

function esc(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function cell(value: string | number | null | undefined): string {
  if (value == null || value === "") return "—";
  return esc(String(value));
}

function dateLabel(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function buildAdminReportHtml(payload: AdminReportPayload): string {
  const logo = logoDataUrl();
  const company = payload.company;
  const addressHtml = company.addressLines
    .map((line) => `<div>${esc(line)}</div>`)
    .join("");

  const summaryHtml = payload.summary
    .map(
      (item) => `
      <div class="stat">
        <div class="stat-label">${esc(item.label)}</div>
        <div class="stat-value">${esc(String(item.value))}</div>
      </div>`,
    )
    .join("");

  const headHtml = payload.columns
    .map((col) => `<th>${esc(col.label)}</th>`)
    .join("");

  const bodyHtml =
    payload.rows.length === 0
      ? `<tr><td colspan="${payload.columns.length}" class="empty">No rows for this filter set.</td></tr>`
      : payload.rows
          .map((row) => {
            const cells = payload.columns
              .map((col) => `<td>${cell(row[col.key])}</td>`)
              .join("");
            return `<tr>${cells}</tr>`;
          })
          .join("");

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>${esc(payload.title)} ${esc(payload.number)} — TechTivAI</title>
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="https://fonts.googleapis.com/css2?family=Manrope:wght@500;600;700;800&family=Noto+Sans:wght@400;500;600;700&display=swap" rel="stylesheet" />
  <style>
    @page { size: A4; margin: 14mm 14mm 16mm 14mm; }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      font-family: "Noto Sans", system-ui, sans-serif;
      color: #0a2a1a;
      background: #ffffff;
      font-size: 10pt;
      line-height: 1.4;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }
    .page { max-width: 182mm; margin: 0 auto; }
    .header {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      gap: 20px;
      padding-bottom: 14px;
      border-bottom: 2px solid #c6ff00;
    }
    .brand { display: flex; gap: 12px; align-items: flex-start; }
    .brand img {
      width: 36px; height: 36px; object-fit: contain;
      mix-blend-mode: multiply;
    }
    .brand h1 {
      margin: 0;
      font-family: Manrope, sans-serif;
      font-size: 16pt;
      font-weight: 800;
      letter-spacing: -0.02em;
      color: #0a2a1a;
    }
    .brand .legal {
      margin-top: 4px;
      color: #2a6e52;
      font-size: 8.5pt;
      line-height: 1.35;
    }
    .meta { text-align: right; font-size: 9pt; color: #2a6e52; }
    .meta strong {
      display: block;
      color: #0a2a1a;
      font-family: Manrope, sans-serif;
      font-size: 12pt;
      font-weight: 800;
      margin-bottom: 4px;
    }
    .hero { margin: 18px 0 14px; }
    .hero .eyebrow {
      font-size: 8.5pt;
      text-transform: uppercase;
      letter-spacing: 0.08em;
      color: #2a6e52;
      font-weight: 700;
    }
    .hero h2 {
      margin: 4px 0 6px;
      font-family: Manrope, sans-serif;
      font-size: 22pt;
      font-weight: 800;
      letter-spacing: -0.03em;
      color: #0a2a1a;
    }
    .hero p {
      margin: 0;
      color: #2a6e52;
      font-size: 9.5pt;
      max-width: 140mm;
    }
    .period {
      margin-top: 8px;
      display: inline-block;
      padding: 3px 9px;
      border-radius: 999px;
      background: rgba(198, 255, 0, 0.35);
      color: #0a2a1a;
      font-size: 8.5pt;
      font-weight: 700;
    }
    .stats {
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      gap: 10px;
      margin: 16px 0 18px;
    }
    .stat {
      border: 1px solid rgba(10, 42, 26, 0.12);
      border-radius: 10px;
      padding: 10px 12px;
      background: #f7fcf9;
    }
    .stat-label {
      font-size: 7.5pt;
      text-transform: uppercase;
      letter-spacing: 0.06em;
      color: #2a6e52;
      font-weight: 700;
    }
    .stat-value {
      margin-top: 4px;
      font-family: Manrope, sans-serif;
      font-size: 14pt;
      font-weight: 800;
      color: #0a2a1a;
      word-break: break-word;
    }
    .footnote {
      margin: 0 0 12px;
      font-size: 8.5pt;
      color: #2a6e52;
    }
    table {
      width: 100%;
      border-collapse: collapse;
      font-size: 8.5pt;
    }
    thead { display: table-header-group; }
    thead th {
      text-align: left;
      padding: 7px 5px;
      border-bottom: 1.5px solid rgba(10, 42, 26, 0.2);
      color: #2a6e52;
      font-size: 7.5pt;
      text-transform: uppercase;
      letter-spacing: 0.04em;
      background: #ffffff;
    }
    tbody td {
      padding: 7px 5px;
      border-bottom: 1px solid rgba(10, 42, 26, 0.08);
      vertical-align: top;
      color: #0a2a1a;
    }
    tbody tr { page-break-inside: avoid; }
    td.empty {
      text-align: center;
      color: #2a6e52;
      padding: 18px 6px;
    }
    .footer {
      margin-top: 18px;
      padding-top: 10px;
      border-top: 1px solid rgba(10, 42, 26, 0.12);
      font-size: 8pt;
      color: #2a6e52;
      display: flex;
      justify-content: space-between;
      gap: 12px;
    }
  </style>
</head>
<body>
  <div class="page">
    <header class="header">
      <div class="brand">
        <img src="${logo}" alt="TechTivAI" />
        <div>
          <h1>${esc(company.name)}</h1>
          <div class="legal">
            ${addressHtml}
            <div>${esc(company.email)}</div>
          </div>
        </div>
      </div>
      <div class="meta">
        <strong>${esc(payload.number)}</strong>
        <div>Generated ${esc(dateLabel(payload.generatedAt))}</div>
        <div>${payload.rows.length} row${payload.rows.length === 1 ? "" : "s"}</div>
      </div>
    </header>

    <section class="hero">
      <div class="eyebrow">Admin report</div>
      <h2>${esc(payload.title)}</h2>
      <p>${esc(payload.description)}</p>
      ${
        payload.periodLabel
          ? `<div class="period">${esc(payload.periodLabel)}</div>`
          : ""
      }
    </section>

    ${payload.summary.length ? `<div class="stats">${summaryHtml}</div>` : ""}
    ${
      payload.footnote
        ? `<p class="footnote">${esc(payload.footnote)}</p>`
        : ""
    }

    <table>
      <thead><tr>${headHtml}</tr></thead>
      <tbody>${bodyHtml}</tbody>
    </table>

    <footer class="footer">
      <div>${esc(company.name)} · Confidential</div>
      <div>${esc(payload.number)}</div>
    </footer>
  </div>
</body>
</html>`;
}
