import { NextResponse } from "next/server";
import { z } from "zod";
import { arePlansOpen, stripePlansConfigured } from "@/lib/billing/settings";
import { getPlan } from "@/lib/billing/plans";
import { ensurePlanPrice } from "@/lib/billing/stripe-plans";
import { appBaseUrl, getStripe } from "@/lib/billing/stripe";
import { isPendingGuestEmail, verifyGuestAccess } from "@/lib/analysis/guest";
import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/session";

const bodySchema = z.object({
  plan: z.enum(["solo", "pro", "agency"]),
  interval: z.enum(["month", "year"]),
  /** The analysis the customer was about to start. They come back to it after paying. */
  analysisId: z.string().min(1).optional(),
  guestAccessToken: z.string().uuid().optional(),
});

/**
 * Tie the waiting analysis to this account so it can be started from the portal.
 * Returns the analysis id only when this customer owns it or holds its guest token.
 */
async function claimWaitingAnalysis(input: {
  analysisId: string | undefined;
  guestAccessToken: string | undefined;
  userId: string;
  email: string;
}): Promise<string | null> {
  if (!input.analysisId) return null;
  const analysis = await prisma.analysis.findUnique({
    where: { id: input.analysisId },
    select: {
      id: true,
      guestAccessToken: true,
      leadId: true,
      lead: { select: { email: true, userId: true } },
    },
  });
  if (!analysis) return null;

  const leadEmail = analysis.lead.email.trim().toLowerCase();
  const owns = leadEmail === input.email || analysis.lead.userId === input.userId;
  if (owns) return analysis.id;

  const tokenOk = verifyGuestAccess(analysis.guestAccessToken, input.guestAccessToken);
  if (tokenOk && isPendingGuestEmail(leadEmail)) {
    await prisma.lead.update({
      where: { id: analysis.leadId },
      data: { email: input.email, userId: input.userId },
    });
    await prisma.analysis.update({
      where: { id: analysis.id },
      data: { emailCapturedAt: new Date() },
    });
    return analysis.id;
  }
  return null;
}

export async function POST(request: Request) {
  try {
    if (!(await arePlansOpen())) {
      return NextResponse.json({ error: "Plans are not open yet" }, { status: 409 });
    }

    const parsed = bodySchema.safeParse(await request.json());
    if (!parsed.success) {
      return NextResponse.json({ error: "Choose a plan and a billing period" }, { status: 400 });
    }

    const session = await getSession();
    const email = session?.user.email?.trim().toLowerCase() ?? "";
    if (!session || !email) {
      return NextResponse.json({ error: "Sign in to choose a plan" }, { status: 401 });
    }

    const stripe = getStripe();
    if (!stripe || !stripePlansConfigured()) {
      return NextResponse.json({ error: "Stripe is not configured yet" }, { status: 503 });
    }

    const plan = getPlan(parsed.data.plan);
    if (!plan) {
      return NextResponse.json({ error: "Unknown plan" }, { status: 400 });
    }

    const current = await prisma.subscription.findFirst({
      where: { email, status: { in: ["ACTIVE", "PAST_DUE"] } },
      select: { id: true },
    });
    if (current) {
      return NextResponse.json(
        { error: "You already have a plan. Change it from Manage billing." },
        { status: 409 },
      );
    }

    // Reuse the Stripe customer from an earlier plan or a $5 payment so invoices stay together.
    const [earlierPlan, earlierPayment] = await Promise.all([
      prisma.subscription.findFirst({
        where: { email },
        orderBy: { createdAt: "desc" },
        select: { stripeCustomerId: true },
      }),
      prisma.payment.findFirst({
        where: { email, stripeCustomerId: { not: null } },
        orderBy: { createdAt: "desc" },
        select: { stripeCustomerId: true },
      }),
    ]);
    const customerId =
      earlierPlan?.stripeCustomerId ?? earlierPayment?.stripeCustomerId ?? null;

    const waitingAnalysisId = await claimWaitingAnalysis({
      analysisId: parsed.data.analysisId,
      guestAccessToken: parsed.data.guestAccessToken,
      userId: session.user.id,
      email,
    });

    const { priceId } = await ensurePlanPrice(stripe, plan.key, parsed.data.interval);
    const base = appBaseUrl();
    const metadata = {
      email,
      userId: session.user.id,
      plan: plan.key,
      interval: parsed.data.interval,
      ...(waitingAnalysisId ? { analysisId: waitingAnalysisId } : {}),
    };

    const checkout = await stripe.checkout.sessions.create({
      mode: "subscription",
      line_items: [{ price: priceId, quantity: 1 }],
      ...(customerId ? { customer: customerId } : { customer_email: email }),
      allow_promotion_codes: true,
      success_url: waitingAnalysisId
        ? `${base}/dashboard/analyze?plan=success&resume=${waitingAnalysisId}`
        : `${base}/dashboard/billing?plan=success`,
      cancel_url: `${base}/pricing?plan=cancel#plans`,
      metadata,
      subscription_data: { metadata },
    });

    if (!checkout.url) {
      return NextResponse.json(
        { error: "Stripe did not return a checkout link" },
        { status: 502 },
      );
    }
    return NextResponse.json({ url: checkout.url });
  } catch (error) {
    console.error("[api/payments/subscribe]", error);
    return NextResponse.json({ error: "Could not start checkout" }, { status: 500 });
  }
}
