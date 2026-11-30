import { logoDataUrl } from "./logo.js";
import type { InvoicePayload } from "./types.js";

function esc(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function money(cents: number, currency: string): string {
  try {
    return new Intl.NumberFormat("en-US", {
      style: "currency",
      currency: currency.toUpperCase(),
    }).format(cents / 100);
  } catch {
    return `$${(cents / 100).toFixed(2)}`;
  }
}

function dateLabel(iso: string | null | undefined): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleDateString("en-US", {
    year: "numeric",
    month: "long",
    day: "numeric",
  });
}

export function buildInvoiceHtml(payload: InvoicePayload): string {
  const logo = logoDataUrl();
  const company = payload.company;
  const amount = money(payload.amountCents, payload.currency);
  const subtotal = money(payload.subtotalCents, payload.currency);
  const tax =
    payload.taxCents > 0 ? money(payload.taxCents, payload.currency) : null;
  const period =
    payload.periodStart || payload.periodEnd
      ? `${dateLabel(payload.periodStart)} – ${dateLabel(payload.periodEnd)}`
      : null;
  const ref =
    payload.stripeInvoiceId ||
    payload.stripePaymentIntentId ||
    null;

  const lines = payload.lineItems
    .map(
      (item) => `
      <tr>
        <td class="desc">${esc(item.description)}</td>
        <td class="num">${item.quantity}</td>
        <td class="num">${esc(money(item.unitAmountCents, payload.currency))}</td>
        <td class="num">${esc(money(item.amountCents, payload.currency))}</td>
      </tr>`,
    )
    .join("");

  const addressHtml = company.addressLines
    .map((line) => `<div>${esc(line)}</div>`)
    .join("");

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>Invoice ${esc(payload.number)} — TechTivAI</title>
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
      font-size: 11pt;
      line-height: 1.45;
    }
    .page { max-width: 180mm; margin: 0 auto; }
    .header {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      gap: 24px;
      padding-bottom: 18px;
      border-bottom: 2px solid #c6ff00;
    }
    .brand { display: flex; gap: 12px; align-items: flex-start; }
    .brand img {
      width: 40px; height: 40px; object-fit: contain;
      mix-blend-mode: multiply;
    }
    .brand h1 {
      margin: 0;
      font-family: Manrope, sans-serif;
      font-size: 18pt;
      font-weight: 800;
      letter-spacing: -0.02em;
    }
    .brand .legal {
      margin-top: 4px;
      color: #2a6e52;
      font-size: 9pt;
      line-height: 1.35;
    }
    .meta { text-align: right; font-size: 9.5pt; color: #2a6e52; }
    .meta strong {
      display: block;
      color: #0a2a1a;
      font-family: Manrope, sans-serif;
      font-size: 14pt;
      font-weight: 800;
      margin-bottom: 6px;
    }
    .hero {
      display: flex;
      justify-content: space-between;
      align-items: flex-end;
      gap: 20px;
      margin: 22px 0 18px;
    }
    .hero .label {
      font-size: 9pt;
      text-transform: uppercase;
      letter-spacing: 0.08em;
      color: #2a6e52;
      font-weight: 700;
    }
    .hero .amount {
      font-family: Manrope, sans-serif;
      font-size: 32pt;
      font-weight: 800;
      letter-spacing: -0.03em;
      color: #0a2a1a;
      line-height: 1;
    }
    .status {
      display: inline-block;
      margin-top: 8px;
      padding: 4px 10px;
      border-radius: 999px;
      background: rgba(198, 255, 0, 0.35);
      color: #0a2a1a;
      font-size: 9pt;
      font-weight: 700;
      letter-spacing: 0.04em;
      text-transform: uppercase;
    }
    .grid {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 18px;
      margin-bottom: 20px;
      font-size: 9.5pt;
    }
    .grid h2 {
      margin: 0 0 6px;
      font-size: 9pt;
      text-transform: uppercase;
      letter-spacing: 0.06em;
      color: #2a6e52;
      font-weight: 700;
    }
    .grid p { margin: 0; }
    table {
      width: 100%;
      border-collapse: collapse;
      font-size: 9.5pt;
    }
    thead th {
      text-align: left;
      padding: 8px 6px;
      border-bottom: 1.5px solid rgba(10, 42, 26, 0.18);
      color: #2a6e52;
      font-size: 8.5pt;
      text-transform: uppercase;
      letter-spacing: 0.05em;
    }
    thead th.num, tbody td.num { text-align: right; }
    tbody td {
      padding: 10px 6px;
      border-bottom: 1px solid rgba(10, 42, 26, 0.08);
      vertical-align: top;
    }
    tbody td.desc { width: 55%; }
    .totals {
      margin-top: 14px;
      margin-left: auto;
      width: 220px;
      font-size: 10pt;
    }
    .totals .row {
      display: flex;
      justify-content: space-between;
      padding: 4px 0;
      color: #2a6e52;
    }
    .totals .row.paid {
      margin-top: 6px;
      padding-top: 8px;
      border-top: 2px solid #0a2a1a;
      color: #0a2a1a;
      font-family: Manrope, sans-serif;
      font-weight: 800;
      font-size: 12pt;
    }
    .memo {
      margin-top: 22px;
      padding: 12px 14px;
      background: #f4fbf7;
      border-left: 3px solid #3de8ff;
      font-size: 9.5pt;
      color: #2a6e52;
    }
    .footer {
      margin-top: 28px;
      padding-top: 14px;
      border-top: 1px solid rgba(10, 42, 26, 0.12);
      font-size: 8.5pt;
      color: #2a6e52;
      display: flex;
      justify-content: space-between;
      gap: 16px;
    }
    .footer a { color: #006e8a; text-decoration: none; font-weight: 600; }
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
            ${company.taxId ? `<div>Tax ID · ${esc(company.taxId)}</div>` : ""}
          </div>
        </div>
      </div>
      <div class="meta">
        <strong>Invoice</strong>
        <div>${esc(payload.number)}</div>
        <div>Issued ${esc(dateLabel(payload.issuedAt))}</div>
        <div>Paid ${esc(dateLabel(payload.paidAt))}</div>
      </div>
    </header>

    <div class="hero">
      <div>
        <div class="label">Amount paid</div>
        <div class="amount">${esc(amount)}</div>
        <span class="status">${esc(payload.status)}</span>
      </div>
    </div>

    <div class="grid">
      <div>
        <h2>Bill to</h2>
        ${payload.customerName ? `<p><strong>${esc(payload.customerName)}</strong></p>` : ""}
        <p>${esc(payload.email)}</p>
        ${payload.planName ? `<p style="margin-top:6px">Plan · ${esc(payload.planName)}</p>` : ""}
        ${payload.domain ? `<p style="margin-top:6px">Website · ${esc(payload.domain)}</p>` : ""}
      </div>
      <div>
        <h2>Payment details</h2>
        ${period ? `<p>Period · ${esc(period)}</p>` : ""}
        ${payload.paymentMethodLabel ? `<p>Method · ${esc(payload.paymentMethodLabel)}</p>` : ""}
        ${ref ? `<p>Reference · ${esc(ref)}</p>` : ""}
      </div>
    </div>

    <table>
      <thead>
        <tr>
          <th>Description</th>
          <th class="num">Qty</th>
          <th class="num">Unit</th>
          <th class="num">Amount</th>
        </tr>
      </thead>
      <tbody>
        ${lines}
      </tbody>
    </table>

    <div class="totals">
      <div class="row"><span>Subtotal</span><span>${esc(subtotal)}</span></div>
      ${tax ? `<div class="row"><span>Tax</span><span>${esc(tax)}</span></div>` : ""}
      <div class="row paid"><span>Amount paid</span><span>${esc(amount)}</span></div>
    </div>

    ${payload.memo ? `<div class="memo">${esc(payload.memo)}</div>` : ""}

    <footer class="footer">
      <div>
        Thank you for your business.<br />
        Questions? ${esc(company.email)}
      </div>
      <div>
        <a href="${esc(payload.manageUrl)}">Manage billing</a>
        ${company.website ? `<br /><a href="${esc(company.website)}">${esc(company.website.replace(/^https?:\/\//, ""))}</a>` : ""}
      </div>
    </footer>
  </div>
</body>
</html>`;
}
