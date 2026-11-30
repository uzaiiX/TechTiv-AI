import { logoDataUrl } from "./logo.js";
import type { SubscriberPackagePayload } from "./types.js";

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

export function buildPackageHtml(payload: SubscriberPackagePayload): string {
  const logo = logoDataUrl();
  const company = payload.company;
  const price = money(payload.amountCents, payload.currency);
  const intervalLabel = payload.interval === "year" ? "Yearly" : "Monthly";
  const features = payload.features
    .map((f) => `<li>${esc(f)}</li>`)
    .join("");
  const addressHtml = company.addressLines
    .map((line) => `<div>${esc(line)}</div>`)
    .join("");
  const savings =
    payload.interval === "year" &&
    payload.yearlySavingsCents != null &&
    payload.yearlySavingsCents > 0
      ? money(payload.yearlySavingsCents, payload.currency)
      : null;

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>Plan confirmation ${esc(payload.number)} — TechTivAI</title>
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
      border-bottom: 2px solid #3de8ff;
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
      font-size: 13pt;
      font-weight: 800;
      margin-bottom: 6px;
    }
    .hero {
      margin: 24px 0 20px;
      padding: 18px 20px;
      background: linear-gradient(135deg, #f4fbf7 0%, #eefcff 100%);
      border-radius: 8px;
      border: 1px solid rgba(61, 232, 255, 0.35);
    }
    .hero .eyebrow {
      margin: 0;
      font-size: 9pt;
      text-transform: uppercase;
      letter-spacing: 0.08em;
      color: #2a6e52;
      font-weight: 700;
    }
    .hero h2 {
      margin: 6px 0 0;
      font-family: Manrope, sans-serif;
      font-size: 26pt;
      font-weight: 800;
      letter-spacing: -0.03em;
    }
    .hero .price {
      margin-top: 8px;
      font-size: 14pt;
      font-weight: 700;
    }
    .hero .savings {
      margin-top: 4px;
      color: #006e8a;
      font-size: 9.5pt;
      font-weight: 600;
    }
    .stats {
      display: grid;
      grid-template-columns: repeat(4, 1fr);
      gap: 12px;
      margin-bottom: 22px;
    }
    .stat {
      padding: 12px;
      border: 1px solid rgba(10, 42, 26, 0.1);
      border-radius: 6px;
    }
    .stat .k {
      font-size: 8pt;
      text-transform: uppercase;
      letter-spacing: 0.06em;
      color: #2a6e52;
      font-weight: 700;
    }
    .stat .v {
      margin-top: 4px;
      font-family: Manrope, sans-serif;
      font-weight: 800;
      font-size: 12pt;
    }
    h3 {
      margin: 0 0 10px;
      font-family: Manrope, sans-serif;
      font-size: 12pt;
      font-weight: 800;
    }
    ul {
      margin: 0;
      padding: 0 0 0 18px;
    }
    li { margin: 4px 0; font-size: 10pt; }
    .memo {
      margin-top: 20px;
      padding: 12px 14px;
      background: #f4fbf7;
      border-left: 3px solid #c6ff00;
      font-size: 9.5pt;
      color: #2a6e52;
    }
    .cta {
      margin-top: 24px;
      display: inline-block;
      padding: 10px 16px;
      background: #0a2a1a;
      color: #c6ff00;
      text-decoration: none;
      font-family: Manrope, sans-serif;
      font-weight: 700;
      font-size: 10pt;
      border-radius: 6px;
    }
    .footer {
      margin-top: 28px;
      padding-top: 14px;
      border-top: 1px solid rgba(10, 42, 26, 0.12);
      font-size: 8.5pt;
      color: #2a6e52;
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
        <strong>Plan confirmation</strong>
        <div>${esc(payload.number)}</div>
        <div>Issued ${esc(dateLabel(payload.issuedAt))}</div>
        <div>${esc(payload.email)}</div>
      </div>
    </header>

    <div class="hero">
      <p class="eyebrow">Your package</p>
      <h2>${esc(payload.planName)} · ${esc(intervalLabel)}</h2>
      <div class="price">${esc(price)} / ${payload.interval === "year" ? "year" : "month"}</div>
      ${
        savings
          ? `<div class="savings">You save ${esc(savings)} vs monthly${
              payload.monthsFreeOnYearly
                ? ` (${payload.monthsFreeOnYearly} months free)`
                : ""
            }</div>`
          : ""
      }
    </div>

    <div class="stats">
      <div class="stat">
        <div class="k">Blueprints / month</div>
        <div class="v">${payload.creditsPerPeriod}</div>
      </div>
      <div class="stat">
        <div class="k">Seats</div>
        <div class="v">${payload.seats}</div>
      </div>
      <div class="stat">
        <div class="k">Starts</div>
        <div class="v" style="font-size:10pt">${esc(dateLabel(payload.periodStart))}</div>
      </div>
      <div class="stat">
        <div class="k">Renews</div>
        <div class="v" style="font-size:10pt">${esc(dateLabel(payload.periodEnd))}</div>
      </div>
    </div>

    <h3>What is included</h3>
    <ul>${features}</ul>

    ${payload.memo ? `<div class="memo">${esc(payload.memo)}</div>` : ""}

    <a class="cta" href="${esc(payload.manageUrl)}">Manage plan</a>

    <footer class="footer">
      This confirmation is separate from your invoice. For billing questions contact ${esc(company.email)}.
    </footer>
  </div>
</body>
</html>`;
}
