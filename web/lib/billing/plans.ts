/**
 * Track A: self-serve plans. One credit is one full website analysis (blueprint).
 * Prices are in cents. Yearly is ten months of the monthly price (two months free).
 */

export type PlanKey = "solo" | "pro" | "agency";
export type PlanInterval = "month" | "year";

export type SelfServePlan = {
  key: PlanKey;
  name: string;
  tagline: string;
  monthlyCents: number;
  yearlyCents: number;
  creditsPerPeriod: number;
  seats: number;
  featured?: boolean;
  features: readonly string[];
};

export const SELF_SERVE_PLANS: readonly SelfServePlan[] = [
  {
    key: "solo",
    name: "Solo",
    tagline: "For one founder or operator checking a few websites a month",
    monthlyCents: 1900,
    yearlyCents: 19000,
    creditsPerPeriod: 5,
    seats: 1,
    features: [
      "5 full blueprints every month",
      "AI consultant chat",
      "PDF download",
      "Private or public share link",
      "Email support",
    ],
  },
  {
    key: "pro",
    name: "Pro",
    tagline: "For small teams that review websites every week",
    monthlyCents: 5900,
    yearlyCents: 59000,
    creditsPerPeriod: 20,
    seats: 3,
    featured: true,
    features: [
      "20 full blueprints every month",
      "AI consultant chat and voice",
      "PDF download and share links",
      "Priority research queue",
      "3 seats",
      "Faster email support",
    ],
  },
  {
    key: "agency",
    name: "Agency",
    tagline: "For agencies that run blueprints for their clients",
    monthlyCents: 19900,
    yearlyCents: 199000,
    creditsPerPeriod: 80,
    seats: 10,
    features: [
      "80 full blueprints every month",
      "AI consultant chat and voice",
      "Client workspaces and branded PDF",
      "Priority research queue",
      "10 seats",
      "Email support and a monthly call",
    ],
  },
] as const;

export function getPlan(key: string | null | undefined): SelfServePlan | null {
  return SELF_SERVE_PLANS.find((plan) => plan.key === key) ?? null;
}

export function isPlanKey(value: unknown): value is PlanKey {
  return SELF_SERVE_PLANS.some((plan) => plan.key === value);
}

export function isPlanInterval(value: unknown): value is PlanInterval {
  return value === "month" || value === "year";
}

export function planPriceCents(plan: SelfServePlan, interval: PlanInterval): number {
  return interval === "year" ? plan.yearlyCents : plan.monthlyCents;
}

/** Stripe price lookup key, e.g. techtiv_pro_year. Lets us find the price without storing ids. */
export function planLookupKey(key: PlanKey, interval: PlanInterval): string {
  return `techtiv_${key}_${interval}`;
}

export function parsePlanLookupKey(
  lookupKey: string | null | undefined,
): { plan: PlanKey; interval: PlanInterval } | null {
  const match = /^techtiv_(solo|pro|agency)_(month|year)$/.exec(lookupKey ?? "");
  if (!match) return null;
  return { plan: match[1] as PlanKey, interval: match[2] as PlanInterval };
}

export function monthsFreeOnYearly(plan: SelfServePlan): number {
  return Math.round(12 - plan.yearlyCents / plan.monthlyCents);
}
