# TechTivAI - Documents and Reports Plan

What the manager asked for: "create crystal reports using MongoDB or SQL for invoices, NDAs, agreements, blueprints, FSDs, and monthly or annual subscriber packages." Also improve our current reports.

This plan says what that means, what we already have, what to use, and the order to build it.

---

## 1. What the request means

**Crystal Reports** is a SAP tool that designs a fixed-layout report once, connects it to a database, and prints it as a PDF for each record. Typical uses are invoices and statements.

We should copy the **job**, not the tool:

- Crystal Reports only runs on Windows and .NET Framework, uses a paid per-seat licence, and its newest runtime does not support .NET 8 or later. Our stack is Next.js, Node and Postgres, so it does not fit.
- The modern way is the same idea in code: one template per document type, filled with data from the database, and rendered to a PDF.

So there are **two things** to build:

| Part | What it is | Examples |
|---|---|---|
| **A. Documents** | One designed template per document, filled with a client's data, issued as a numbered PDF | Invoice, NDA, agreement, blueprint, FSD, subscriber package |
| **B. Reports** | Admin screens that query the database with filters and export the result | Revenue by month, invoice register, subscribers, credits used |

**MongoDB or SQL:** use **SQL**. We already run Postgres, and Postgres `jsonb` stores flexible document data. A second database would add cost and work with no gain here. MongoDB only wins on very large, fast-changing documents or sharding, and we need neither.

---

## 2. What we have today

| Area | Today | Problem |
|---|---|---|
| Blueprint PDF | `buildProposalPdf` in `web/lib/dashboard/build-pdf.ts` draws every line by hand with `pdf-lib` | Hard to change, easy to overlap text |
| Fonts and languages | Helvetica only, and every non-ASCII character is stripped | Accents, Urdu and Arabic names are lost |
| Page design | No logo, cover page, page numbers, footer or table of contents | Does not look like a paid document |
| Storage | The PDF is rebuilt on every download. `Proposal.pdfUrl` is never filled | No saved copy, no version, no proof of what the client received |
| Web report vs PDF | Two separate layouts | They can drift apart |
| Invoices | Only Stripe's own receipts | No branded invoice, no invoice list for us |
| NDAs, agreements, FSDs | Nothing | Done by hand outside the system |
| Subscriber packages | Plan rows in the database, no document | A subscriber has no plan confirmation |
| Admin reports | Counts on the analytics page | No revenue, invoice or subscriber reports |

---

## 3. Research: what to use

### 3.1 Making the PDF

| Option | How it works | Good | Weak |
|---|---|---|---|
| **HTML and CSS rendered by Chromium** (Playwright, or Gotenberg as a separate container) | Design the document as a web page, print it to PDF | Same design as the portal report, full Unicode and right-to-left support, headers, footers and page numbers | Needs Chromium. Not suitable inside a Vercel function |
| `@react-pdf/renderer` | React components become a PDF with no browser | Light, runs anywhere, deterministic | Small CSS subset, no grid, right-to-left only partly supported |
| Typst | A typesetting language | Very fast, great typography | New language for the team to learn |
| `pdf-lib` (today) | Draw by coordinates | Good for editing or filling existing PDFs | Wrong tool for building documents from scratch |

**Recommendation: HTML and CSS templates rendered by Chromium inside our worker.** Reasons:

- The worker is already a long-running Node service, so it can hold a browser. The website on Vercel cannot.
- One design for the portal report and the PDF, so they always match.
- Fonts that support every language we may meet.
- Keep `pdf-lib` only for small jobs such as merging a signature page.

### 3.2 Signing NDAs and agreements

| Option | Cost | Notes |
|---|---|---|
| **Documenso** (open source, AGPL) | Free self-hosted, or $40 a month for Teams with API and embedded signing | Using it through its API is fine. Changing its code privately needs a paid licence |
| **DocuSeal** (open source) | Free self-hosted, or $20 per user a month plus $0.20 per completed signing | Simple API |
| BoldSign | $30 a month minimum, $0.75 per envelope | Hosted only |
| Dropbox Sign API | $75 a month for 50 requests | The API is sold apart from the app |
| DocuSign | About $30 per user a month, 100 envelopes per user a year | Costly for automation |

**Recommendation: start with Documenso Teams ($40 a month) or DocuSeal, used through the API.** We keep our own database as the record, and the signing service only collects signatures and returns the signed PDF.

### 3.3 Document content, from what agencies use

- **NDA:** parties, purpose, what counts as confidential, term, exclusions, return or deletion, governing law, signatures.
- **Services agreement and statement of work:** objective, scope, exclusions, deliverables with testable acceptance criteria, timeline and client duties, fees and payment schedule, change control, intellectual property, warranty, handover, termination, liability, governing law.
- **FSD (functional specification):** purpose and scope, users and roles, numbered functional requirements (FR-1, FR-2) with inputs, outputs and rules, screens and states, data model, non-functional needs, integrations, out of scope, assumptions and open questions, approval.

A lawyer must review the NDA and agreement text. We write the system, not the legal wording.

---

## 4. Design

### 4.1 Data

All in Postgres. Money and customers are normal columns. Template data and the frozen copy of the document data are `jsonb`.

| Table | Holds |
|---|---|
| `DocumentTemplate` | Type, version, language, the HTML template, the list of fields it needs, published or draft |
| `Document` | Number (for example `INV-2026-0042`), type, status (draft, issued, signed, void), template version used, the **frozen data** used to build it, link to the stored PDF, file hash, and links to company, lead, analysis, subscription or payment |
| `DocumentSequence` | The next number for each type and year, so numbers have no gaps |
| `Invoice` and `InvoiceLine` | Real columns for amount, tax, currency, due date, paid date and each line |
| `DocumentSignature` | Who signs, when, from where, and the provider's reference |
| `BillingProfile` | A company's legal name, address and tax number |

Rules:

1. **Freeze on issue.** The data is copied into the document when it is issued. Later edits to a lead or price never change an issued document.
2. **Never overwrite.** A correction creates a new version that points to the old one.
3. **Store the PDF** in object storage (S3, R2 or Vercel Blob) with its hash. Clients get short-lived signed links.
4. **Log every view, download and signature** for audit.

### 4.2 How a document is made

1. A trigger asks for a document: a payment, a finished analysis, or an admin pressing Generate.
2. A `render-document` job goes onto the queue, like analysis jobs do now.
3. The worker loads the template and the frozen data, renders the PDF in Chromium, saves it and marks the document issued.
4. The portal or admin screen shows the document with Download and, for agreements, Send for signature.

Documents that carry legal weight (NDA, agreement, FSD) get a human approval step before they are issued.

---

## 5. The six documents

| Document | Built from | Needs a person? | Notes |
|---|---|---|---|
| **Invoice** | A Stripe payment, a plan invoice, or a manual invoice for done-for-you work | No for Stripe money. Yes for manual | For Stripe money we mirror Stripe's invoice and add our branded PDF. For retainers we use Stripe Invoicing so payment and the PDF stay linked. Tax rules need a decision from the business |
| **NDA** | Template with party names, date, term, governing law | Yes, approve before sending | Sent for e-signature, signed copy stored |
| **Agreement** (services agreement and statement of work) | A clause library plus the plan and scope | Yes | Built from the chosen Track B or C package |
| **Blueprint** | The finished analysis (`reportJson`) | No | Rebuilt on the new engine, see section 6 |
| **FSD** | An approved blueprint opportunity, the consultant chat, and the build request | Yes. AI drafts, an engineer edits and approves | Numbered requirements so estimates and change requests can point to them |
| **Subscriber package** | A subscription (plan, interval, price, credits, renewal date, terms) | No for Track A. Yes for Tracks B and C | A plan confirmation sent when the plan starts and when it renews or changes |

"Monthly or annual subscriber packages" is covered twice: as a **document** for each subscriber (above), and as an **admin report** on all subscribers (section 7).

---

## 6. Improving the blueprint report

These fixes come first because every other document reuses the same engine.

1. **Cover page:** logo, client and website, document number, version, date, and a score summary.
2. **Contents page and page numbers** on every page, with a footer holding the document number and a link or QR code to the live report at `/reports/[id]`.
3. **Real fonts:** a font set that covers accents, Urdu and Arabic, so no characters are stripped.
4. **Real tables and charts** for the scorecard, competitors, ROI and roadmap, instead of text lines.
5. **One-page executive summary** first: the score, the three biggest problems, the three best opportunities, and the next step.
6. ~~**Evidence appendix** that lists sources and how sure we are of each finding. The data already exists in~~ `AnalysisEvidence`~~.~~
7. **Same design as the portal report**, so the PDF and the screen cannot drift apart.
8. **Saved, versioned copies:** every issued PDF is stored with a hash, and a rerun makes version 2 instead of replacing version 1.
9. **A "what next" page** that links to the consultant and the build request.
10. **A watermark or short version** for free blueprints, and the full version after payment, if the business wants that split.

---

## 7. Admin reports (the Crystal Reports part)

A new **Reports** area in the admin panel. Each report has filters, a table, totals and an export to PDF, CSV and Excel. Data comes straight from Postgres queries or views.

| Report | Filters | Columns |
|---|---|---|
| Revenue | Month, year, source ($5, plan, retainer) | Amount, refunds, net |
| Invoice register | Status, client, date | Number, client, amount, due, paid |
| Subscribers | Plan, interval, status | Plan, price, renewal, blueprints left |
| Subscriber packages by plan | Month | Active, new, cancelled, monthly recurring revenue |
| Credits | Plan, month | Granted, used, expired |
| Blueprints | Status, date, cost | Count, average cost, failure rate |
| Documents | Type, status | Issued, signed, waiting for signature |
| Sales pipeline | Lead status | Leads, proposals sent, won |

For open-ended questions later, we can connect a dashboard tool such as Metabase to a read-only copy of the database. That is optional.

---

## 8. Build order

| Phase | What | Size |
|---|---|---|
| **0. Decide** | Confirm this reading with the manager. Get the legal name, address and tax details, the NDA and agreement text from a lawyer, and pick the signing service | 1 to 2 days |
| **1. Foundation** | Document tables, numbering, storage, the render job in the worker, the first HTML template. Move the **blueprint** to it with the section 6 fixes | Large |
| **2. Money documents** | Invoices and subscriber packages, tied to the Stripe events we already receive | Medium |
| **3. Agreements** | NDA and services agreement templates, clause library, admin approval, e-signature, signed copy stored | Large |
| **4. FSD** | AI draft from the blueprint and consultant chat, admin editor, approval, numbered requirements | Medium |
| **5. Admin reports** | The Reports area in section 7, with exports | Medium |

Phases 2 and 5 can run side by side after phase 1.

---

## 9. Risks

- **Legal wording:** templates need a lawyer. A wrong NDA is worse than none.
- **Tax and invoice rules** differ by country. Decide the issuing company and tax setup before phase 2.
- **Privacy:** documents hold client names, prices and contracts. Use private storage, short-lived links, access checks on every download and an audit log.
- **E-signature validity** depends on country. The signing service gives an audit trail, but the lawyer confirms it is enough.
- **Browser in the worker:** Chromium needs memory. Keep the render job on the worker only and limit how many run at once.
- **Template changes:** a new template version must never change an issued document. The frozen data and stored PDF cover this.

---

## 10. Decisions needed from the manager

1. Do we understand "crystal reports" correctly: designed, numbered documents plus admin reports, not the SAP product?
2. Is **SQL (Postgres)** acceptable, so we do not add MongoDB?
3. Who writes or approves the NDA and agreement text, and in which country's law?
4. Which company issues invoices, and what tax details go on them?
5. Do we use **Documenso** or **DocuSeal** for signing, and is about $40 a month acceptable?
6. Should the free blueprint be a shorter PDF than the paid one?
7. Which should come first after the blueprint: invoices, or NDAs and agreements?

---

## 11. Sources

Public pages read in November 2026: SAP Crystal Reports maintenance and runtime notes and Crystal Reports replacement guides (Basedash, Bold Reports, Majorsilence Reporting), Node.js PDF comparisons (Gotenberg, Puppeteer, react-pdf, Typst), PostgreSQL JSONB and MongoDB comparisons, e-signature pricing (Documenso, DocuSeal, BoldSign, Dropbox Sign, DocuSign), and public FSD and statement of work templates. Findings about our own system come from `web/lib/dashboard/build-pdf.ts`, `web/prisma/schema.prisma` and the PDF route.
