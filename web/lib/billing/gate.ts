import { FREE_ANALYSIS_LIMIT, FREE_ANALYSIS_WINDOW_DAYS } from "@/lib/analysis/constants";
import { isPayingClient } from "@/lib/analysis/rate-limit";
import { isPendingGuestEmail } from "@/lib/analysis/guest";
import { prisma } from "@/lib/prisma";
import { decideCharge, type ChargeDecision } from "@/lib/billing/decide";
import {
  findSpendableSubscription,
  refundPlanCredit,
  spendPlanCredit,
} from "@/lib/billing/credits";

export type PipelineGate =
  | { status: "allow" }
  | { status: "use_credit"; paymentId: string }
  | { status: "use_plan_credit"; subscriptionId: string }
  | { status: "email_required" }
  | { status: "payment_required"; email: string; planSignIn?: boolean };

/** One spent credit, from a plan or a bought $5 payment. */
export type ClaimedCredit =
  | { kind: "payment"; paymentId: string }
  | { kind: "plan"; subscriptionId: string };

function windowStart(): Date {
  const since = new Date();
  since.setDate(since.getDate() - FREE_ANALYSIS_WINDOW_DAYS);
  return since;
}

export function hasRealBillingEmail(email: string | null | undefined): boolean {
  if (!email?.trim()) return false;
  return !isPendingGuestEmail(email);
}

export async function gatePipelineStart(input: {
  email: string | null | undefined;
  excludeAnalysisId?: string;
  /**
   * Plan credits are spent only by the signed-in owner of the plan.
   * An email typed by a guest is not proof that the plan is theirs.
   */
  planCreditAllowed?: boolean;
}): Promise<PipelineGate> {
  const email = input.email?.trim().toLowerCase() ?? "";
  const real = hasRealBillingEmail(email);

  const [freeRunsUsed, isSalesClient, credit, foundPlanCredit] = real
    ? await Promise.all([
        prisma.analysis.count({
          where: {
            ...(input.excludeAnalysisId
              ? { id: { not: input.excludeAnalysisId } }
              : {}),
            status: { not: "FAILED" },
            createdAt: { gte: windowStart() },
            lead: { email },
          },
        }),
        isPayingClient(email),
        prisma.payment.findFirst({
          where: { email, status: "PAID", consumedAt: null },
          orderBy: { paidAt: "asc" },
          select: { id: true },
        }),
        findSpendableSubscription(email),
      ])
    : [0, false, null, null];

  const planCredit = input.planCreditAllowed ? foundPlanCredit : null;
  const planNeedsSignIn = Boolean(foundPlanCredit) && !input.planCreditAllowed;

  const decision: ChargeDecision = decideCharge({
    hasRealEmail: real,
    freeRunsUsed,
    freeLimit: FREE_ANALYSIS_LIMIT,
    isSalesClient,
    hasPlanCredit: Boolean(planCredit),
    hasUnusedCredit: Boolean(credit),
  });

  if (decision === "email_required") return { status: "email_required" };
  if (decision === "payment_required") {
    return {
      status: "payment_required",
      email,
      ...(planNeedsSignIn ? { planSignIn: true } : {}),
    };
  }
  if (decision === "use_plan_credit" && planCredit) {
    return { status: "use_plan_credit", subscriptionId: planCredit.id };
  }
  if (decision === "use_credit" && credit) {
    return { status: "use_credit", paymentId: credit.id };
  }
  return { status: "allow" };
}

/** The credit a gate result asks us to spend, or null when nothing is spent. */
export function creditFromGate(gate: PipelineGate): ClaimedCredit | null {
  if (gate.status === "use_credit") {
    return { kind: "payment", paymentId: gate.paymentId };
  }
  if (gate.status === "use_plan_credit") {
    return { kind: "plan", subscriptionId: gate.subscriptionId };
  }
  return null;
}

/** Claim a credit. Returns false if another request already took it. */
export async function claimCredit(
  credit: ClaimedCredit,
  analysisId: string,
): Promise<boolean> {
  if (credit.kind === "plan") {
    return spendPlanCredit(credit.subscriptionId, analysisId);
  }
  return consumeCredit(credit.paymentId, analysisId);
}

export async function giveBackCredit(
  credit: ClaimedCredit,
  analysisId: string,
): Promise<void> {
  if (credit.kind === "plan") {
    await refundPlanCredit(analysisId);
    return;
  }
  await releaseCredit(credit.paymentId);
}

/** Claim a paid credit. Returns false if another request already took it. */
export async function consumeCredit(
  paymentId: string,
  analysisId: string,
): Promise<boolean> {
  const taken = await prisma.payment.updateMany({
    where: { id: paymentId, status: "PAID", consumedAt: null },
    data: { consumedAt: new Date(), analysisId },
  });
  return taken.count === 1;
}

export async function releaseCredit(paymentId: string): Promise<void> {
  await prisma.payment.updateMany({
    where: { id: paymentId, status: "PAID" },
    data: { consumedAt: null, analysisId: null },
  });
}
