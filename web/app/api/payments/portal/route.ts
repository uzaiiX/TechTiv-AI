import { NextResponse } from "next/server";
import { stripePlansConfigured } from "@/lib/billing/settings";
import { ensurePortalConfiguration } from "@/lib/billing/stripe-plans";
import { appBaseUrl, getStripe } from "@/lib/billing/stripe";
import { findLatestSubscription } from "@/lib/billing/subscriptions";
import { getSession } from "@/lib/session";

/** Opens Stripe's customer portal: card, invoices, switch plan, cancel. */
export async function POST() {
  try {
    const session = await getSession();
    const email = session?.user.email?.trim().toLowerCase() ?? "";
    if (!session || !email) {
      return NextResponse.json({ error: "Sign in first" }, { status: 401 });
    }

    const stripe = getStripe();
    if (!stripe || !stripePlansConfigured()) {
      return NextResponse.json({ error: "Stripe is not configured yet" }, { status: 503 });
    }

    const subscription = await findLatestSubscription(email);
    if (!subscription) {
      return NextResponse.json({ error: "No plan on this account" }, { status: 404 });
    }

    const configuration = await ensurePortalConfiguration(stripe);
    const portal = await stripe.billingPortal.sessions.create({
      customer: subscription.stripeCustomerId,
      configuration,
      return_url: `${appBaseUrl()}/dashboard/billing`,
    });
    return NextResponse.json({ url: portal.url });
  } catch (error) {
    console.error("[api/payments/portal]", error);
    return NextResponse.json({ error: "Could not open billing" }, { status: 500 });
  }
}
