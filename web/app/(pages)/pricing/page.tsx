import type { Metadata } from "next";
import { PricingPageView } from "@/components/pages/pricing/pricing-page-view";
import { arePlansOpen } from "@/lib/billing/settings";
import { findLatestSubscription } from "@/lib/billing/subscriptions";
import { getSession } from "@/lib/session";

export const metadata: Metadata = {
  title: "Pricing",
  description:
    "Self-serve blueprint plans, done-for-you automation, and managed AI agents, with monthly and yearly pricing.",
};

type PageProps = {
  searchParams: Promise<{ plan?: string; analysisId?: string; token?: string }>;
};

export default async function PricingPage({ searchParams }: PageProps) {
  const query = await searchParams;
  const plansOpen = await arePlansOpen();
  const session = plansOpen ? await getSession() : null;
  const email = session?.user.email?.trim().toLowerCase() ?? "";

  const subscription =
    plansOpen && email ? await findLatestSubscription(email) : null;
  const active =
    subscription &&
    (subscription.status === "ACTIVE" || subscription.status === "PAST_DUE")
      ? subscription
      : null;

  return (
    <PricingPageView
      plansOpen={plansOpen}
      signedIn={Boolean(session)}
      currentPlan={
        active
          ? {
              plan: active.plan as "solo" | "pro" | "agency",
              interval: active.interval === "YEAR" ? "year" : "month",
            }
          : null
      }
      waitingAnalysis={
        query.analysisId
          ? { analysisId: query.analysisId, guestAccessToken: query.token ?? null }
          : null
      }
      notice={
        query.plan === "cancel"
          ? "Checkout was not completed. You can choose a plan when you are ready."
          : null
      }
    />
  );
}
