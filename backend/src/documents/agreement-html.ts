import { logoDataUrl } from "./logo.js";
import type { ServicesAgreementPayload } from "./types.js";

function esc(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function dateLabel(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleDateString("en-US", {
    year: "numeric",
    month: "long",
    day: "numeric",
  });
}

function bodyHtml(body: string): string {
  return body
    .split(/\n+/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => `<p>${esc(line)}</p>`)
    .join("");
}

export function buildAgreementHtml(payload: ServicesAgreementPayload): string {
  const logo = logoDataUrl();
  const company = payload.company;
  const addressHtml = company.addressLines
    .map((line) => `<div>${esc(line)}</div>`)
    .join("");
  const sectionsHtml = payload.sections
    .map(
      (section) => `
    <h2>${esc(section.heading)}</h2>
    ${bodyHtml(section.body)}`,
    )
    .join("");

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>${esc(payload.documentTitle)} ${esc(payload.number)} — TechTivAI</title>
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="https://fonts.googleapis.com/css2?family=Manrope:wght@500;600;700;800&family=Noto+Sans:wght@400;500;600;700&display=swap" rel="stylesheet" />
  <style>
    @page { size: A4; margin: 14mm 16mm 16mm 16mm; }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      font-family: "Noto Sans", system-ui, sans-serif;
      color: #0a2a1a;
      background: #ffffff;
      font-size: 10pt;
      line-height: 1.45;
    }
    .page { max-width: 180mm; margin: 0 auto; }
    .header {
      display: flex;
      justify-content: space-between;
      gap: 20px;
      padding-bottom: 14px;
      border-bottom: 2px solid #3de8ff;
    }
    .brand { display: flex; gap: 10px; }
    .brand img { width: 36px; height: 36px; object-fit: contain; mix-blend-mode: multiply; }
    .brand h1 { margin: 0; font-family: Manrope, sans-serif; font-size: 16pt; font-weight: 800; }
    .brand .legal { margin-top: 4px; color: #2a6e52; font-size: 8.5pt; }
    .meta { text-align: right; font-size: 9pt; color: #2a6e52; }
    .meta strong {
      display: block; color: #0a2a1a; font-family: Manrope, sans-serif;
      font-size: 13pt; font-weight: 800; margin-bottom: 4px;
    }
    h2 {
      margin: 14px 0 6px;
      font-family: Manrope, sans-serif;
      font-size: 11pt;
      font-weight: 800;
    }
    p { margin: 0 0 8px; }
    .grid { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; margin: 16px 0; font-size: 9.5pt; }
    /* Tables keep signature blocks intact across Chromium page breaks (grid/flex do not). */
    .sign-block {
      margin-top: 20px;
      break-inside: avoid;
      page-break-inside: avoid;
    }
    .sign {
      width: 100%;
      border-collapse: separate;
      border-spacing: 18px 0;
      table-layout: fixed;
    }
    .sign-box {
      width: 50%;
      vertical-align: top;
      border: 1px solid rgba(10, 42, 26, 0.15);
      border-radius: 6px;
      padding: 12px;
      break-inside: avoid;
      page-break-inside: avoid;
    }
    .sign-box .label {
      font-size: 8pt; text-transform: uppercase; letter-spacing: 0.06em;
      color: #2a6e52; font-weight: 700; margin-bottom: 10px;
    }
    .line { border-bottom: 1px solid rgba(10, 42, 26, 0.35); margin: 14px 0 4px; height: 18px; }
    .hint { font-size: 8pt; color: #2a6e52; }
    .footer {
      margin-top: 18px; padding-top: 10px;
      border-top: 1px solid rgba(10, 42, 26, 0.12);
      font-size: 8pt; color: #2a6e52;
      break-inside: avoid;
      page-break-inside: avoid;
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
          <div class="legal">${addressHtml}<div>${esc(company.email)}</div></div>
        </div>
      </div>
      <div class="meta">
        <strong>${esc(payload.documentTitle)}</strong>
        <div>${esc(payload.number)}</div>
        <div>Effective ${esc(dateLabel(payload.effectiveDate))}</div>
        ${payload.planName ? `<div>${esc(payload.planName)}</div>` : ""}
      </div>
    </header>

    <div class="grid">
      <div>
        <strong>Provider — ${esc(company.name)}</strong>
        <div>${esc(company.email)}</div>
      </div>
      <div>
        <strong>Client — ${esc(payload.partyName)}</strong>
        <div>${esc(payload.partyEmail)}</div>
        ${payload.partyAddress ? `<div>${esc(payload.partyAddress)}</div>` : ""}
      </div>
    </div>

    ${sectionsHtml}

    <div class="sign-block">
      <table class="sign" role="presentation">
        <tr>
          <td class="sign-box">
            <div class="label">Provider — ${esc(company.name)}</div>
            <div class="hint">Name / title</div><div class="line"></div>
            <div class="hint">Signature</div><div class="line"></div>
            <div class="hint">Date</div><div class="line"></div>
          </td>
          <td class="sign-box">
            <div class="label">Client — ${esc(payload.partyName)}</div>
            <div class="hint">Name / title</div><div class="line"></div>
            <div class="hint">Signature</div><div class="line"></div>
            <div class="hint">Date</div><div class="line"></div>
          </td>
        </tr>
      </table>
      <footer class="footer">
        ${esc(payload.footerNote)}
        Contact: ${esc(company.email)}. Portal: ${esc(payload.portalUrl)}.
      </footer>
    </div>
  </div>
</body>
</html>`;
}
