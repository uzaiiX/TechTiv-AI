# TechTivAI — plan for a full commercial product

The live product can analyze a business, write a blueprint, take a $5 test payment for the next website, and hand a build request to the team. A commercial product also has to charge the right thing, stay up when the worker fails, and do more than hand the client a document to read.

Build in this order. Each phase uses what is already in the database. Do not start subscriptions, agency seats, or a mobile app before the $5 credit and the worker are solid.

## What already exists

- One free analysis per email every 60 days (`FREE_ANALYSIS_LIMIT` in `web/lib/analysis/constants.ts`). The gate is `prepareResearchGate` in `web/lib/consultation/research-gate.ts`. Deep research does not start until that gate allows it.
- A `Payment` row is one credit: `PENDING`, `PAID`, `FAILED`, `REFUNDED`, `COMPED`. `consumedAt` marks the credit as used. `stripeCustomerId` is saved for a later subscription. `StripeEvent` stops a repeated webhook from granting two runs.
- `BillingSetting.paymentsEnabled` is the admin switch. Off means the gate always allows the run.
- Checkout is `POST /api/payments/checkout`. The webhook is `POST /api/payments/webhook`. The portal page is `/dashboard/billing`.
- The consultant (text and browser voice) hangs off a finished analysis. It is not metered.
- A quiet run is only detected in the browser after five minutes (`RESEARCH_STALL_MS`). The worker itself does not mark the job failed or alert the admin.
- Growth, Scale, and the implementation quote are not Stripe products.

## 1. Make $5 a credit, not the product

**Goal.** $5 buys one extra analysis. A second paid credit can be offered later. It does not buy the build, a monthly plan, or unlimited use.

**Engineering.**

- Keep `Payment` as the ledger. One `PAID` row with `consumedAt = null` is one unused credit. `gatePipelineStart` already spends that credit. Do not add a second balance table.
- Cap how many unused credits one email can buy. Start at two. Checkout refuses a third open credit.
- Copy on `/dashboard/billing` and on the pay step must say the charge is for one more website analysis. The Billing page already has this sentence. Keep it on the Stripe Checkout product name too, so the receipt matches the screen.
- Do not attach the $5 price to Growth, Scale, or `Proposal.costEstimateUSD`. Those stay sales leads (`implementationStatus` on `Lead`).

**Done when.** A second website cannot start research without a `PAID` credit, a third purchase is refused, and the receipt says “one analysis,” not “TechTivAI platform.”

## 2. Turn on live billing

**Goal.** Managers and real clients can pay on the public site. Test keys never run in production.

**Engineering.**

- Production env on Vercel, separate from local `.env`: `STRIPE_SECRET_KEY` (`sk_live_...` only after one live test; `sk_test_...` until then), `STRIPE_WEBHOOK_SECRET` from a Dashboard endpoint aimed at `https://<production-host>/api/payments/webhook`, `STRIPE_BLUEPRINT_PRICE_ID`, `NEXT_PUBLIC_APP_URL` with no trailing slash.
- Dashboard webhook events stay `checkout.session.completed`, `checkout.session.expired`, `charge.refunded`. The local `stripe listen` secret is not valid there.
- `arePaymentsEnabled()` stays false until one real $5 payment on production shows `PAID` in admin and the analysis actually queues.
- Webhook handler already verifies the signature and writes `StripeEvent` first. Do not trust the success URL. The Billing page already says “pending until Stripe confirms.”

**Done when.** One live $5 payment creates one `PAID` row, one analysis job, and a second delivery of the same event does nothing.

## 3. Make a stopped worker a failed job

**Goal.** A Redis timeout cannot leave an analysis in `CRAWLING` for hours. The five-minute screen pause is a backup, not the source of truth.

**Engineering.**

- In the BullMQ worker, set a stalled-job limit and a job timeout. On stall or throw, set `Analysis.status = FAILED`, write `errorMsg`, and append one `AnalysisActivity` of kind `warning`. The portal already shows failed runs and Try again (`web/lib/analysis/retry.ts` already allows retry of a stalled run).
- Emit one admin alert (the existing Resend path) when a job fails or when the worker cannot connect to Redis for more than a minute. Include analysis id, domain, and the last status.
- Keep `RESEARCH_STALL_MS` so the browser still pauses if the worker process dies without writing `FAILED`.
- Do not let the status stream stay open after `DONE`, `FAILED`, or stall. That close path is already in `web/app/api/analysis/[id]/stream/route.ts`. Add a server-side max lifetime so a forgotten tab cannot hold a connection for hours.

**Done when.** Killing Redis mid-run marks the analysis `FAILED` within one job cycle, the admin gets one email, and Try again enqueues a new job only after Redis is back.

## 4. Monthly plans and agency credits

**Goal.** A client can keep talking to the consultant about the services in their blueprint, and an agency can run a set number of analyses for its own clients. The $5 credit stays the entry. The plan does not replace it.

**Engineering.**

- New models, same schema file (`web/prisma/schema.prisma`), then `scripts/sync-prisma-schema.sh`:
  - `Plan`: Stripe price id, monthly price, included analysis credits, consultant access flag.
  - `Subscription`: `userId` or `organizationId`, `stripeCustomerId`, `stripeSubscriptionId`, status, `currentPeriodEnd`.
  - `CreditLedger`: append-only grants and spends (`source` = `free` | `payment` | `subscription` | `refund`). Spending a credit is one row, not a mutable counter, so a retry cannot double-spend.
  - `Organization` and `OrganizationMember` only when the agency case is built. A member spends the org pool, not their personal free run. Do not merge `Lead` and `User`.
- Checkout for a plan is Stripe `mode: "subscription"` with `customer` set to `Payment.stripeCustomerId` when one already exists. New webhook events: `customer.subscription.updated`, `customer.subscription.deleted`, `invoice.paid`, `invoice.payment_failed`. Same `StripeEvent` idempotency table.
- `prepareResearchGate` becomes the only entitlement check. Order: active subscription credits, then unused `PAID` payment, then the one free run, then paywall. Consultant routes (`web/app/api/consultant/*`) check the same function: a finished blueprint they own, or an active plan. Voice minutes can be a column on `Plan` later. Do not meter voice in the first subscription release.
- Billing page lists the plan, the period end, credits left, and the $5 history. Admin Payments stays the ledger. Subscriptions leave the “billing is off” page only when this phase ships.
- A failed invoice sets the subscription to past due and stops new credits. It does not delete blueprints already delivered.

**Done when.** An agency with a plan can start N analyses in a period, the N+1 run hits checkout or a clear “no credits” state, and canceling the plan stops new credits without removing old reports.

## 5. From a report to a system that does the work

**Goal.** The blueprint stops being only a document. The client can approve a recommended service and see that work move. This is the production SaaS step. It is not “the AI rebuilds their company by itself.”

**Engineering.**

- Do the market pass first, as a written choice, before new tables. Compare tools that diagnose a business and then run one workflow (CRM follow-up, inbox, booking). Pick one service type already present in `recommendedServices` to execute. Do not build all six recommendation types.
- Promote that chosen service from JSON inside `Proposal.reportJson` into a `WorkItem`: blueprint id, service key, status (`proposed` → `approved` → `in_progress` → `delivered`), owner admin, client-visible log. “Ask us to build this” already creates a `Lead` with `implementationStatus`. A `WorkItem` is the client-facing board for that same lead, not a second sales pipeline.
- The first execution is human delivery with a status the client can see. The second execution, only after the first is used, is one automated draft (for example a workflow spec or a follow-up sequence) generated from that blueprint and stored on the `WorkItem`. It does not call the client’s CRM until a person approves the send.
- Consultant context (`web/lib/consultant/context.ts`) should load the approved `WorkItem`s so the chat talks about the work in progress, not only the original report.

**Done when.** Approving one recommended service creates one tracked work item, the client sees its status, and the consultant answers from that item. No autonomous send to a client system.

## 6. Leave these out of this plan

- Mobile app. Same API later. No new backend for it now.
- Phone-number calls (Vapi, Twilio). Browser voice on the blueprint stays the voice product.
- Charging the implementation quote or the $999 / $1,999 tiers through Stripe.

## Order and gates

1. $5 credit copy and cap. Gate: checkout text matches Billing, third credit is refused.
2. Live billing. Gate: one real $5 payment on production, webhook verified, switch still the kill switch.
3. Worker failure. Gate: a forced Redis drop marks `FAILED` and emails admin once.
4. Subscription and agency credits. Gate: N runs succeed, N+1 is blocked, cancel stops new credits.
5. One executed service. Gate: one approved recommendation becomes a visible work item. Market choice is written down before the schema change.
