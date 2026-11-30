import type Stripe from "stripe";
import {
  SELF_SERVE_PLANS,
  planLookupKey,
  planPriceCents,
  type PlanInterval,
  type PlanKey,
  type SelfServePlan,
} from "@/lib/billing/plans";

/**
 * Stripe prices are found by lookup key (techtiv_pro_year) and created on first use,
 * so the same code works in test mode and live mode without copying price ids around.
 */

const INTERVALS: readonly PlanInterval[] = ["month", "year"];
const priceCache = new Map<string, { priceId: string; productId: string }>();
let portalConfigurationId: string | null = null;

async function findPrice(
  stripe: Stripe,
  lookupKey: string,
): Promise<Stripe.Price | null> {
  const found = await stripe.prices.list({
    lookup_keys: [lookupKey],
    active: true,
    limit: 1,
  });
  return found.data[0] ?? null;
}

function productIdOf(price: Stripe.Price): string {
  return typeof price.product === "string" ? price.product : price.product.id;
}

async function productIdForPlan(
  stripe: Stripe,
  plan: SelfServePlan,
): Promise<string | null> {
  for (const interval of INTERVALS) {
    const existing = await findPrice(stripe, planLookupKey(plan.key, interval));
    if (existing) return productIdOf(existing);
  }
  return null;
}

export async function ensurePlanPrice(
  stripe: Stripe,
  planKey: PlanKey,
  interval: PlanInterval,
): Promise<{ priceId: string; productId: string }> {
  const lookupKey = planLookupKey(planKey, interval);
  const cached = priceCache.get(lookupKey);
  if (cached) return cached;

  const plan = SELF_SERVE_PLANS.find((item) => item.key === planKey);
  if (!plan) throw new Error(`Unknown plan ${planKey}`);
  const amount = planPriceCents(plan, interval);

  const existing = await findPrice(stripe, lookupKey);
  if (existing && existing.unit_amount === amount) {
    const result = { priceId: existing.id, productId: productIdOf(existing) };
    priceCache.set(lookupKey, result);
    return result;
  }

  const productId =
    (existing ? productIdOf(existing) : null) ??
    (await productIdForPlan(stripe, plan));

  const priceParams: Stripe.PriceCreateParams = {
    currency: "usd",
    unit_amount: amount,
    recurring: { interval },
    lookup_key: lookupKey,
    transfer_lookup_key: true,
    metadata: { techtiv_plan: plan.key, techtiv_interval: interval },
    ...(productId
      ? { product: productId }
      : {
          product_data: {
            name: `TechTivAI ${plan.name}`,
            metadata: { techtiv_plan: plan.key },
          },
        }),
  };

  let created: Stripe.Price;
  try {
    created = await stripe.prices.create(priceParams);
  } catch (error) {
    // Another request created it first.
    const again = await findPrice(stripe, lookupKey);
    if (!again) throw error;
    created = again;
  }

  const result = { priceId: created.id, productId: productIdOf(created) };
  priceCache.set(lookupKey, result);
  return result;
}

/**
 * Customer portal: update card, see invoices, cancel at period end, and switch plan.
 * Created once and found again by its metadata.
 */
export async function ensurePortalConfiguration(stripe: Stripe): Promise<string> {
  if (portalConfigurationId) return portalConfigurationId;

  const existing = await stripe.billingPortal.configurations.list({
    active: true,
    limit: 100,
  });
  const ours = existing.data.find((item) => item.metadata?.app === "techtivai");
  if (ours) {
    portalConfigurationId = ours.id;
    return ours.id;
  }

  const byProduct = new Map<string, string[]>();
  for (const plan of SELF_SERVE_PLANS) {
    for (const interval of INTERVALS) {
      const { priceId, productId } = await ensurePlanPrice(stripe, plan.key, interval);
      byProduct.set(productId, [...(byProduct.get(productId) ?? []), priceId]);
    }
  }

  const created = await stripe.billingPortal.configurations.create({
    metadata: { app: "techtivai" },
    business_profile: { headline: "Manage your TechTivAI plan" },
    features: {
      invoice_history: { enabled: true },
      payment_method_update: { enabled: true },
      subscription_cancel: { enabled: true, mode: "at_period_end" },
      subscription_update: {
        enabled: true,
        default_allowed_updates: ["price"],
        proration_behavior: "create_prorations",
        products: [...byProduct.entries()].map(([product, prices]) => ({
          product,
          prices,
        })),
      },
    },
  });
  portalConfigurationId = created.id;
  return created.id;
}
