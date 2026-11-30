import { logoDataUrl } from "./logo.js";
import type { FsdPayload } from "./types.js";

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

function bullets(items: string[]): string {
  if (!items.length) return `<p class="empty">None listed.</p>`;
  return `<ul>${items.map((item) => `<li>${esc(item)}</li>`).join("")}</ul>`;
}

export function buildFsdHtml(payload: FsdPayload): string {
  const logo = logoDataUrl();
  const company = payload.company;
  const addressHtml = company.addressLines
    .map((line) => `<div>${esc(line)}</div>`)
    .join("");

  const rolesRows = payload.roles
    .map(
      (row) => `
      <tr>
        <td><strong>${esc(row.role)}</strong></td>
        <td>${esc(row.canDo)}</td>
      </tr>`,
    )
    .join("");

  const frRegister = payload.requirements
    .map(
      (req) => `
      <tr>
        <td class="mono">${esc(req.id)}</td>
        <td><strong>${esc(req.name)}</strong></td>
        <td class="cap">${esc(req.priority)}</td>
        <td>${esc(req.behavior)}</td>
      </tr>`,
    )
    .join("");

  const frDetail = payload.requirements
    .map(
      (req) => `
    <article class="fr">
      <h3><span class="mono">${esc(req.id)}</span> ${esc(req.name)}
        <span class="chip">${esc(req.priority)}</span></h3>
      <p><strong>Behavior.</strong> ${esc(req.behavior)}</p>
      ${req.inputs ? `<p><strong>Inputs.</strong> ${esc(req.inputs)}</p>` : ""}
      ${req.outputs ? `<p><strong>Outputs.</strong> ${esc(req.outputs)}</p>` : ""}
      ${req.rules ? `<p><strong>Rules.</strong> ${esc(req.rules)}</p>` : ""}
    </article>`,
    )
    .join("");

  const screensRows = payload.screens
    .map(
      (row) => `
      <tr>
        <td><strong>${esc(row.name)}</strong></td>
        <td>${esc(row.purpose)}</td>
        <td>${esc(row.states)}</td>
      </tr>`,
    )
    .join("");

  const dataRows = payload.dataModel
    .map(
      (row) => `
      <tr>
        <td><strong>${esc(row.entity)}</strong></td>
        <td>${esc(row.fields)}</td>
        <td>${esc(row.relationships)}</td>
      </tr>`,
    )
    .join("");

  const integrationRows = payload.integrations
    .map(
      (row) => `
      <tr>
        <td><strong>${esc(row.system)}</strong></td>
        <td>${esc(row.dataFlow)}</td>
      </tr>`,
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
      border-bottom: 2px solid #c6ff00;
    }
    .brand { display: flex; gap: 10px; }
    .brand img { width: 36px; height: 36px; object-fit: contain; mix-blend-mode: multiply; }
    .brand h1 { margin: 0; font-family: Manrope, sans-serif; font-size: 16pt; font-weight: 800; }
    .brand .legal { margin-top: 4px; color: #2a6e52; font-size: 8.5pt; }
    .meta { text-align: right; font-size: 9pt; color: #2a6e52; }
    .meta strong {
      display: block; color: #0a2a1a; font-family: Manrope, sans-serif;
      font-size: 12pt; font-weight: 800; margin-bottom: 4px;
    }
    h2 {
      margin: 16px 0 6px;
      font-family: Manrope, sans-serif;
      font-size: 11pt;
      font-weight: 800;
    }
    h3 {
      margin: 0 0 6px;
      font-family: Manrope, sans-serif;
      font-size: 10.5pt;
      font-weight: 800;
    }
    p { margin: 0 0 8px; }
    ul { margin: 0 0 8px; padding-left: 18px; }
    .grid { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; margin: 14px 0; font-size: 9.5pt; }
    table.data {
      width: 100%;
      border-collapse: collapse;
      margin: 8px 0 12px;
      font-size: 9pt;
    }
    table.data th, table.data td {
      border: 1px solid rgba(10, 42, 26, 0.12);
      padding: 7px 8px;
      vertical-align: top;
      text-align: left;
    }
    table.data th {
      background: #eefcf4;
      font-size: 8pt;
      text-transform: uppercase;
      letter-spacing: 0.04em;
      color: #2a6e52;
    }
    .mono { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; color: #006e8a; }
    .cap { text-transform: capitalize; }
    .chip {
      display: inline-block;
      margin-left: 6px;
      padding: 1px 6px;
      border-radius: 999px;
      background: #e8f7ef;
      color: #2a6e52;
      font-size: 8pt;
      font-weight: 700;
      text-transform: uppercase;
    }
    .fr {
      border: 1px solid rgba(10, 42, 26, 0.12);
      border-radius: 6px;
      padding: 10px 12px;
      margin: 0 0 10px;
      break-inside: avoid;
      page-break-inside: avoid;
    }
    .empty { color: #2a6e52; font-style: italic; }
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
        <div>${esc(payload.projectName)}</div>
        <div>Effective ${esc(dateLabel(payload.effectiveDate))}</div>
      </div>
    </header>

    <div class="grid">
      <div>
        <strong>Prepared by — ${esc(company.name)}</strong>
        <div>${esc(company.email)}</div>
      </div>
      <div>
        <strong>Client — ${esc(payload.partyName)}</strong>
        <div>${esc(payload.partyEmail)}</div>
        ${payload.partyAddress ? `<div>${esc(payload.partyAddress)}</div>` : ""}
      </div>
    </div>

    <h2>1. Purpose</h2>
    ${bodyHtml(payload.purpose)}

    <h2>2. Scope</h2>
    ${bodyHtml(payload.scope)}

    <h2>3. Users and roles</h2>
    ${
      rolesRows
        ? `<table class="data"><thead><tr><th>Role</th><th>What they can do</th></tr></thead><tbody>${rolesRows}</tbody></table>`
        : `<p class="empty">No roles listed.</p>`
    }

    <h2>4. Functional requirements register</h2>
    <table class="data">
      <thead><tr><th>ID</th><th>Name</th><th>Priority</th><th>Behavior</th></tr></thead>
      <tbody>${frRegister}</tbody>
    </table>

    <h2>5. Requirement detail</h2>
    ${frDetail}

    <h2>6. Screens and states</h2>
    ${
      screensRows
        ? `<table class="data"><thead><tr><th>Screen</th><th>Purpose</th><th>States</th></tr></thead><tbody>${screensRows}</tbody></table>`
        : `<p class="empty">No screens listed.</p>`
    }

    <h2>7. Data model</h2>
    ${
      dataRows
        ? `<table class="data"><thead><tr><th>Entity</th><th>Fields</th><th>Relationships</th></tr></thead><tbody>${dataRows}</tbody></table>`
        : `<p class="empty">No entities listed.</p>`
    }

    <h2>8. Non-functional requirements</h2>
    ${bullets(payload.nfrs)}

    <h2>9. Integrations</h2>
    ${
      integrationRows
        ? `<table class="data"><thead><tr><th>System</th><th>Data flow</th></tr></thead><tbody>${integrationRows}</tbody></table>`
        : `<p class="empty">No integrations listed.</p>`
    }

    <h2>10. Out of scope</h2>
    ${bullets(payload.outOfScope)}

    <h2>11. Assumptions</h2>
    ${bullets(payload.assumptions)}

    <h2>12. Open questions</h2>
    ${bullets(payload.openQuestions)}

    <div class="sign-block">
      <h2>13. Approval</h2>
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
