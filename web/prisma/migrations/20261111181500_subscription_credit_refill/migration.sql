-- Yearly plans are billed once a year but their credits refill every month.

ALTER TABLE "subscription" ADD COLUMN "creditsResetAt" TIMESTAMP(3);
