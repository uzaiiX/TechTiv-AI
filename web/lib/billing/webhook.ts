import { NextResponse } from "next/server";
import type Stripe from "stripe";
import { issuePaymentInvoice } from "@/lib/billing/billing-documents";
import { prisma } from "@/lib/prisma";
import { sendPaymentReceivedEmail } from "@/lib/email/send";
import { appBaseUrl, getStripe } from "@/lib/billing/stripe";
import { handleInvoicePaid, syncSubscription } from "@/lib/billing/subscriptions";

export async function rememberStripeEvent(
  event: Stripe.Event,
): Promise<boolean> {
  try {
    await prisma.stripeEvent.create({
      data: { id: event.id, type: event.type },
    });
    return true;
  } catch (error) {
    const code =
      error && typeof error === "object" && "code" in error
        ? String(error.code)
        : "";
    if (code === "P2002") return false;
    throw error;
  }
}

async function applySubscriptionEvent(event: Stripe.Event): Promise<boolean> {
  const stripe = getStripe();
  if (!stripe) return false;

  if (
    event.type === "customer.subscription.created" ||
    event.type === "customer.subscription.updated" ||
    event.type === "customer.subscription.deleted"
  ) {
    await syncSubscription(stripe, event.data.object as Stripe.Subscription);
    return true;
  }

  if (event.type === "invoice.paid") {
    await handleInvoicePaid(stripe, event.data.object as Stripe.Invoice);
    return true;
  }

  if (event.type === "invoice.payment_failed") {
    const invoice = event.data.object as Stripe.Invoice;
    const ref = invoice.parent?.subscription_details?.subscription;
    const subscriptionId = typeof ref === "string" ? ref : ref?.id;
    if (subscriptionId) {
      await syncSubscription(stripe, await stripe.subscriptions.retrieve(subscriptionId));
    }
    return true;
  }

  if (event.type === "checkout.session.completed") {
    const session = event.data.object as Stripe.Checkout.Session;
    if (session.mode !== "subscription") return false;
    const ref = session.subscription;
    const subscriptionId = typeof ref === "string" ? ref : ref?.id;
    if (subscriptionId) {
      await syncSubscription(stripe, await stripe.subscriptions.retrieve(subscriptionId));
    }
    return true;
  }

  return false;
}

export async function applyStripeEvent(event: Stripe.Event): Promise<void> {
  if (await applySubscriptionEvent(event)) return;

  if (event.type === "checkout.session.completed") {
    const session = event.data.object as Stripe.Checkout.Session;
    if (session.payment_status !== "paid") return;
    const paymentId = session.metadata?.paymentId;
    if (!paymentId) return;

    const amountCents = session.amount_total ?? 0;
    const email = (session.customer_email ?? session.metadata?.email ?? "")
      .trim()
      .toLowerCase();
    const customerId =
      typeof session.customer === "string" ? session.customer : null;
    const paymentIntentId =
      typeof session.payment_intent === "string"
        ? session.payment_intent
        : null;

    const paidAt = new Date();
    const updated = await prisma.payment.updateMany({
      where: { id: paymentId, status: "PENDING" },
      data: {
        status: "PAID",
        amountCents,
        email: email || undefined,
        stripeCustomerId: customerId,
        stripePaymentIntentId: paymentIntentId,
        paidAt,
      },
    });

    if (updated.count === 1) {
      const payment = await prisma.payment.findUnique({
        where: { id: paymentId },
        include: { analysis: { select: { domain: true } } },
      });
      if (payment) {
        try {
          await issuePaymentInvoice({
            id: payment.id,
            email: payment.email,
            amountCents: payment.amountCents,
            currency: payment.currency,
            paidAt: payment.paidAt,
            stripePaymentIntentId: payment.stripePaymentIntentId,
            analysisId: payment.analysisId,
            analysisDomain: payment.analysis?.domain ?? null,
          });
        } catch (error) {
          console.error("[billing] invoice issue failed:", error);
        }
      }

      if (email) {
        const returnPath =
          session.metadata?.returnPath === "/dashboard/analyze" ||
          session.metadata?.returnPath === "/dashboard/billing"
            ? session.metadata.returnPath
            : "/analyze";
        const analysisId = session.metadata?.analysisId;
        try {
          await sendPaymentReceivedEmail({
            to: email,
            continueUrl: `${appBaseUrl()}${returnPath}?payment=success${
              analysisId ? `&analysisId=${analysisId}` : ""
            }`,
          });
        } catch (error) {
          console.error("[billing] payment email failed:", error);
        }
      }
    }
    return;
  }

  if (event.type === "checkout.session.expired") {
    const session = event.data.object as Stripe.Checkout.Session;
    const paymentId = session.metadata?.paymentId;
    if (!paymentId) return;
    await prisma.payment.updateMany({
      where: { id: paymentId, status: "PENDING" },
      data: { status: "FAILED" },
    });
    return;
  }

  if (event.type === "charge.refunded") {
    const charge = event.data.object as Stripe.Charge;
    const paymentIntentId =
      typeof charge.payment_intent === "string" ? charge.payment_intent : null;
    if (!paymentIntentId) return;
    await prisma.payment.updateMany({
      where: { stripePaymentIntentId: paymentIntentId, status: "PAID" },
      data: {
        status: "REFUNDED",
        refundedAt: new Date(),
      },
    });
  }
}

export async function handleStripeWebhook(request: Request): Promise<NextResponse> {
  const stripe = getStripe();
  const secret = process.env.STRIPE_WEBHOOK_SECRET?.trim();
  if (!stripe || !secret) {
    return NextResponse.json(
      { error: "Stripe is not configured" },
      { status: 503 },
    );
  }

  const signature = request.headers.get("stripe-signature");
  if (!signature) {
    return NextResponse.json({ error: "Missing signature" }, { status: 400 });
  }

  const body = await request.text();
  let event: Stripe.Event;
  try {
    event = stripe.webhooks.constructEvent(body, signature, secret);
  } catch (error) {
    console.error("[billing] webhook signature rejected:", error);
    return NextResponse.json({ error: "Invalid signature" }, { status: 400 });
  }

  const fresh = await rememberStripeEvent(event);
  if (!fresh) {
    return NextResponse.json({ received: true, duplicate: true });
  }

  try {
    await applyStripeEvent(event);
  } catch (error) {
    // Forget the event so Stripe's retry is applied instead of skipped as a duplicate.
    await prisma.stripeEvent.delete({ where: { id: event.id } }).catch(() => undefined);
    throw error;
  }
  return NextResponse.json({ received: true });
}
