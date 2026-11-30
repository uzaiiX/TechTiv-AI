import type { Metadata } from "next";
import { AdminPaymentsManager } from "@/components/pages/admin/admin-payments-manager";
import {
  readBillingSwitches,
  stripeIsConfigured,
  stripePlansConfigured,
} from "@/lib/billing/settings";
import { prisma } from "@/lib/prisma";

export const metadata: Metadata = {
  title: "Payments",
  robots: { index: false, follow: false },
};

export default async function AdminPaymentsPage() {
  const switches = await readBillingSwitches();
  let payments: Array<{
    id: string;
    email: string;
    amountCents: number;
    currency: string;
    status: string;
    createdAt: Date;
    paidAt: Date | null;
    consumedAt: Date | null;
    analysis: { domain: string } | null;
    billingDocuments: Array<{ id: string; number: string }>;
  }> = [];

  try {
    payments = await prisma.payment.findMany({
      orderBy: { createdAt: "desc" },
      take: 50,
      select: {
        id: true,
        email: true,
        amountCents: true,
        currency: true,
        status: true,
        createdAt: true,
        paidAt: true,
        consumedAt: true,
        analysis: { select: { domain: true } },
        billingDocuments: {
          where: { kind: "INVOICE" },
          select: { id: true, number: true },
          take: 1,
        },
      },
    });
  } catch (error) {
    console.error("[admin/payments] list failed:", error);
  }

  const subscriptions = await prisma.subscription
    .findMany({
      orderBy: { createdAt: "desc" },
      take: 50,
      select: {
        id: true,
        email: true,
        plan: true,
        interval: true,
        status: true,
        creditsRemaining: true,
        creditsGranted: true,
        currentPeriodEnd: true,
        cancelAtPeriodEnd: true,
      },
    })
    .catch((error: unknown) => {
      console.error("[admin/payments] subscriptions failed:", error);
      return [];
    });

  return (
    <AdminPaymentsManager
      initialEnabled={switches.paymentsEnabled}
      initialPlansEnabled={switches.subscriptionsEnabled}
      stripeConfigured={stripeIsConfigured()}
      stripePlansConfigured={stripePlansConfigured()}
      subscriptions={subscriptions.map((row) => ({
        ...row,
        currentPeriodEnd: row.currentPeriodEnd?.toISOString() ?? null,
      }))}
      payments={payments.map((row) => ({
        id: row.id,
        email: row.email,
        domain: row.analysis?.domain ?? null,
        amountCents: row.amountCents,
        currency: row.currency,
        status: row.status,
        invoiceNumber: row.billingDocuments[0]?.number ?? null,
        createdAt: row.createdAt.toISOString(),
        paidAt: row.paidAt?.toISOString() ?? null,
        consumedAt: row.consumedAt?.toISOString() ?? null,
      }))}
    />
  );
}
