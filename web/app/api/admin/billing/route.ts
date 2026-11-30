import { NextResponse } from "next/server";
import { requireAdminApi } from "@/lib/leads-api";
import {
  readBillingSwitches,
  setPaymentsEnabled,
  setSubscriptionsEnabled,
} from "@/lib/billing/settings";

export async function PATCH(request: Request) {
  const auth = await requireAdminApi();
  if ("error" in auth && auth.error) return auth.error;

  let body: { paymentsEnabled?: unknown; subscriptionsEnabled?: unknown };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const hasPayments = typeof body.paymentsEnabled === "boolean";
  const hasPlans = typeof body.subscriptionsEnabled === "boolean";
  if (!hasPayments && !hasPlans) {
    return NextResponse.json(
      { error: "Send paymentsEnabled or subscriptionsEnabled as true or false" },
      { status: 400 },
    );
  }

  try {
    if (hasPayments) await setPaymentsEnabled(body.paymentsEnabled as boolean);
    if (hasPlans) await setSubscriptionsEnabled(body.subscriptionsEnabled as boolean);
    return NextResponse.json(await readBillingSwitches());
  } catch (error) {
    console.error("[api/admin/billing]", error);
    return NextResponse.json(
      { error: "Could not update the billing switch" },
      { status: 500 },
    );
  }
}
