-- Branded invoices and subscriber package confirmations (PDF rendered on demand).

CREATE TYPE "BillingDocumentKind" AS ENUM ('INVOICE', 'PACKAGE');
CREATE TYPE "BillingDocumentStatus" AS ENUM ('ISSUED', 'VOID');

CREATE TABLE "billing_document" (
    "id" TEXT NOT NULL,
    "number" TEXT NOT NULL,
    "kind" "BillingDocumentKind" NOT NULL,
    "status" "BillingDocumentStatus" NOT NULL DEFAULT 'ISSUED',
    "email" TEXT NOT NULL,
    "userId" TEXT,
    "currency" TEXT NOT NULL DEFAULT 'usd',
    "amountCents" INTEGER NOT NULL DEFAULT 0,
    "taxCents" INTEGER NOT NULL DEFAULT 0,
    "subtotalCents" INTEGER NOT NULL DEFAULT 0,
    "lineItems" JSONB NOT NULL,
    "meta" JSONB,
    "periodStart" TIMESTAMP(3),
    "periodEnd" TIMESTAMP(3),
    "paidAt" TIMESTAMP(3),
    "issuedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "paymentId" TEXT,
    "subscriptionId" TEXT,
    "stripeInvoiceId" TEXT,
    "stripePaymentIntentId" TEXT,
    "analysisId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "billing_document_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "billing_document_number_key" ON "billing_document"("number");
CREATE UNIQUE INDEX "billing_document_stripeInvoiceId_kind_key" ON "billing_document"("stripeInvoiceId", "kind");
CREATE UNIQUE INDEX "billing_document_paymentId_kind_key" ON "billing_document"("paymentId", "kind");
CREATE INDEX "billing_document_email_kind_issuedAt_idx" ON "billing_document"("email", "kind", "issuedAt");
CREATE INDEX "billing_document_subscriptionId_kind_issuedAt_idx" ON "billing_document"("subscriptionId", "kind", "issuedAt");

ALTER TABLE "billing_document" ADD CONSTRAINT "billing_document_paymentId_fkey" FOREIGN KEY ("paymentId") REFERENCES "payment"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "billing_document" ADD CONSTRAINT "billing_document_subscriptionId_fkey" FOREIGN KEY ("subscriptionId") REFERENCES "subscription"("id") ON DELETE SET NULL ON UPDATE CASCADE;

CREATE TABLE "document_sequence" (
    "id" TEXT NOT NULL,
    "prefix" TEXT NOT NULL,
    "year" INTEGER NOT NULL,
    "nextNumber" INTEGER NOT NULL DEFAULT 1,

    CONSTRAINT "document_sequence_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "document_sequence_prefix_year_key" ON "document_sequence"("prefix", "year");
