export type ChargeDecision =
  | "allow"
  | "use_plan_credit"
  | "use_credit"
  | "email_required"
  | "payment_required";

/**
 * Used only when an admin has turned payments on.
 * Order: the free blueprint first, then a plan credit, then a bought $5 credit, then pay.
 */
export function decideCharge(input: {
  hasRealEmail: boolean;
  freeRunsUsed: number;
  freeLimit: number;
  isSalesClient: boolean;
  hasPlanCredit?: boolean;
  hasUnusedCredit: boolean;
}): ChargeDecision {
  if (!input.hasRealEmail) return "email_required";
  if (input.isSalesClient) return "allow";
  if (input.freeRunsUsed < input.freeLimit) return "allow";
  if (input.hasPlanCredit) return "use_plan_credit";
  if (input.hasUnusedCredit) return "use_credit";
  return "payment_required";
}
