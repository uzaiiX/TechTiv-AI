-- Branded NDA and services agreements (PDF rendered on demand; signed copy optional upload).

CREATE TYPE "AgreementDocumentKind" AS ENUM ('NDA', 'AGREEMENT');
CREATE TYPE "AgreementDocumentStatus" AS ENUM ('DRAFT', 'APPROVED', 'SENT', 'SIGNED_RECEIVED', 'VOID');

CREATE TABLE "agreement_document" (
    "id" TEXT NOT NULL,
    "number" TEXT NOT NULL,
    "kind" "AgreementDocumentKind" NOT NULL,
    "status" "AgreementDocumentStatus" NOT NULL DEFAULT 'DRAFT',
    "email" TEXT NOT NULL,
    "userId" TEXT,
    "leadId" TEXT,
    "analysisId" TEXT,
    "partyName" TEXT NOT NULL,
    "partyEmail" TEXT NOT NULL,
    "partyAddress" TEXT,
    "fields" JSONB NOT NULL,
    "adminNotes" TEXT,
    "approvedAt" TIMESTAMP(3),
    "approvedBy" TEXT,
    "sentAt" TIMESTAMP(3),
    "signedPdfKey" TEXT,
    "issuedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "agreement_document_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "agreement_document_number_key" ON "agreement_document"("number");
CREATE INDEX "agreement_document_email_kind_status_issuedAt_idx" ON "agreement_document"("email", "kind", "status", "issuedAt");
CREATE INDEX "agreement_document_leadId_idx" ON "agreement_document"("leadId");
CREATE INDEX "agreement_document_status_issuedAt_idx" ON "agreement_document"("status", "issuedAt");

ALTER TABLE "agreement_document" ADD CONSTRAINT "agreement_document_leadId_fkey" FOREIGN KEY ("leadId") REFERENCES "lead"("id") ON DELETE SET NULL ON UPDATE CASCADE;
