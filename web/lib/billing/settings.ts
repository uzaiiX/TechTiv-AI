import { prisma } from "@/lib/prisma";

const SETTING_ID = "default";

export type BillingSwitches = {
  paymentsEnabled: boolean;
  subscriptionsEnabled: boolean;
};

/** Missing table or a missing row both mean everything stays off. */
export async function readBillingSwitches(): Promise<BillingSwitches> {
  try {
    const row = await prisma.billingSetting.findUnique({
      where: { id: SETTING_ID },
      select: { paymentsEnabled: true, subscriptionsEnabled: true },
    });
    return {
      paymentsEnabled: row?.paymentsEnabled ?? false,
      subscriptionsEnabled: row?.subscriptionsEnabled ?? false,
    };
  } catch (error) {
    console.error("[billing] could not read billing switches:", error);
    return { paymentsEnabled: false, subscriptionsEnabled: false };
  }
}

export async function arePaymentsEnabled(): Promise<boolean> {
  return (await readBillingSwitches()).paymentsEnabled;
}

/**
 * Plans are sold only when both switches are on, because plan credits are spent
 * by the same gate that the payments switch controls.
 */
export async function arePlansOpen(): Promise<boolean> {
  const switches = await readBillingSwitches();
  return switches.paymentsEnabled && switches.subscriptionsEnabled;
}

export async function setPaymentsEnabled(paymentsEnabled: boolean): Promise<boolean> {
  const row = await prisma.billingSetting.upsert({
    where: { id: SETTING_ID },
    create: { id: SETTING_ID, paymentsEnabled },
    update: { paymentsEnabled },
    select: { paymentsEnabled: true },
  });
  return row.paymentsEnabled;
}

export async function setSubscriptionsEnabled(
  subscriptionsEnabled: boolean,
): Promise<boolean> {
  const row = await prisma.billingSetting.upsert({
    where: { id: SETTING_ID },
    create: { id: SETTING_ID, subscriptionsEnabled },
    update: { subscriptionsEnabled },
    select: { subscriptionsEnabled: true },
  });
  return row.subscriptionsEnabled;
}

export function stripeIsConfigured(): boolean {
  return Boolean(
    process.env.STRIPE_SECRET_KEY?.trim() &&
      process.env.STRIPE_WEBHOOK_SECRET?.trim() &&
      process.env.STRIPE_BLUEPRINT_PRICE_ID?.trim(),
  );
}

/** Plans need the secret key and the webhook secret. Prices are created from the plan list. */
export function stripePlansConfigured(): boolean {
  return Boolean(
    process.env.STRIPE_SECRET_KEY?.trim() &&
      process.env.STRIPE_WEBHOOK_SECRET?.trim(),
  );
}
