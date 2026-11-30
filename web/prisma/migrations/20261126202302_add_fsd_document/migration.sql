-- CreateEnum
CREATE TYPE "FsdDocumentStatus" AS ENUM ('DRAFT', 'APPROVED', 'SENT', 'SIGNED_RECEIVED', 'VOID');

-- AlterTable
ALTER TABLE "billing_setting" ALTER COLUMN "updatedAt" DROP DEFAULT;

-- CreateTable
CREATE TABLE "fsd_document" (
    "id" TEXT NOT NULL,
    "number" TEXT NOT NULL,
    "status" "FsdDocumentStatus" NOT NULL DEFAULT 'DRAFT',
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

    CONSTRAINT "fsd_document_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "fsd_document_number_key" ON "fsd_document"("number");

-- CreateIndex
CREATE INDEX "fsd_document_email_status_issuedAt_idx" ON "fsd_document"("email", "status", "issuedAt");

-- CreateIndex
CREATE INDEX "fsd_document_leadId_idx" ON "fsd_document"("leadId");

-- CreateIndex
CREATE INDEX "fsd_document_status_issuedAt_idx" ON "fsd_document"("status", "issuedAt");

-- AddForeignKey
ALTER TABLE "fsd_document" ADD CONSTRAINT "fsd_document_leadId_fkey" FOREIGN KEY ("leadId") REFERENCES "lead"("id") ON DELETE SET NULL ON UPDATE CASCADE;
