-- Self-serve monthly and yearly plans with plan credits. Off until an admin turns subscriptions on.

ALTER TABLE "billing_setting" ADD COLUMN "subscriptionsEnabled" BOOLEAN NOT NULL DEFAULT false;

CREATE TYPE "SubscriptionStatus" AS ENUM ('ACTIVE', 'PAST_DUE', 'CANCELED', 'INCOMPLETE');
CREATE TYPE "SubscriptionInterval" AS ENUM ('MONTH', 'YEAR');
CREATE TYPE "CreditLedgerReason" AS ENUM ('PLAN_GRANT', 'PLAN_CHANGE', 'ANALYSIS_USED', 'ANALYSIS_REFUND', 'EXPIRED', 'ADMIN_ADJUST');

CREATE TABLE "subscription" (
    "id" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "userId" TEXT,
    "plan" TEXT NOT NULL,
    "interval" "SubscriptionInterval" NOT NULL,
    "status" "SubscriptionStatus" NOT NULL DEFAULT 'INCOMPLETE',
    "stripeCustomerId" TEXT NOT NULL,
    "stripeSubscriptionId" TEXT NOT NULL,
    "currentPeriodStart" TIMESTAMP(3),
    "currentPeriodEnd" TIMESTAMP(3),
    "cancelAtPeriodEnd" BOOLEAN NOT NULL DEFAULT false,
    "creditsGranted" INTEGER NOT NULL DEFAULT 0,
    "creditsRemaining" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "subscription_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "credit_ledger" (
    "id" TEXT NOT NULL,
    "subscriptionId" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "delta" INTEGER NOT NULL,
    "balanceAfter" INTEGER NOT NULL,
    "reason" "CreditLedgerReason" NOT NULL,
    "analysisId" TEXT,
    "stripeInvoiceId" TEXT,
    "note" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "credit_ledger_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "subscription_stripeSubscriptionId_key" ON "subscription"("stripeSubscriptionId");
CREATE INDEX "subscription_email_status_idx" ON "subscription"("email", "status");
CREATE INDEX "subscription_stripeCustomerId_idx" ON "subscription"("stripeCustomerId");

CREATE UNIQUE INDEX "credit_ledger_stripeInvoiceId_reason_key" ON "credit_ledger"("stripeInvoiceId", "reason");
CREATE INDEX "credit_ledger_subscriptionId_createdAt_idx" ON "credit_ledger"("subscriptionId", "createdAt");
CREATE INDEX "credit_ledger_analysisId_idx" ON "credit_ledger"("analysisId");

ALTER TABLE "credit_ledger" ADD CONSTRAINT "credit_ledger_subscriptionId_fkey" FOREIGN KEY ("subscriptionId") REFERENCES "subscription"("id") ON DELETE CASCADE ON UPDATE CASCADE;
