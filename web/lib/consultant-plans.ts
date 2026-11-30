/**
 * Track B (done-for-you automation) and Track C (managed AI agents).
 * These are not bought online. Every button goes to a consultant first.
 * Prices are in dollars. Yearly is ten months of the monthly price (two months free).
 */

export type ConsultantTrack = "automation" | "agents";

export type ConsultantPlan = {
  id: string;
  track: ConsultantTrack;
  name: string;
  tagline: string;
  monthly: number | null;
  yearly: number | null;
  setup: number | null;
  featured?: boolean;
  badge?: string;
  features: readonly string[];
};

export const automationPlans: readonly ConsultantPlan[] = [
  {
    id: "automation-starter",
    track: "automation",
    name: "Starter",
    tagline: "Your first automations, built and run for you",
    monthly: 499,
    yearly: 4990,
    setup: 750,
    features: [
      "1 or 2 automated workflows",
      "1 connected system (CRM, email or forms)",
      "Monitoring and fixes",
      "Solo plan blueprint credits included",
      "Quarterly strategy call",
      "Problems answered in 2 business days",
      "Monthly summary",
    ],
  },
  {
    id: "automation-growth",
    track: "automation",
    name: "Growth",
    tagline: "For SMBs automating several processes",
    monthly: 999,
    yearly: 9990,
    setup: 2000,
    featured: true,
    badge: "★ MOST CHOSEN",
    features: [
      "3 to 5 automated workflows",
      "Up to 3 connected systems",
      "Monitoring, fixes and improvements",
      "Pro plan blueprint credits included",
      "Monthly strategy call",
      "Problems answered in 1 business day",
      "Monthly report with numbers",
    ],
  },
  {
    id: "automation-scale",
    track: "automation",
    name: "Scale",
    tagline: "For companies running automation across teams",
    monthly: 1999,
    yearly: 19990,
    setup: 4000,
    features: [
      "6 to 10 automated workflows",
      "Unlimited connected systems",
      "Monitoring, fixes, improvements and new builds",
      "Agency plan blueprint credits included",
      "Strategy call every two weeks",
      "Problems answered in 4 business hours",
      "Weekly report with numbers",
    ],
  },
];

export const agentPlans: readonly ConsultantPlan[] = [
  {
    id: "agents-starter",
    track: "agents",
    name: "Agent Starter",
    tagline: "One AI agent for one job, watched by our team",
    monthly: 1200,
    yearly: 12000,
    setup: 3500,
    features: [
      "1 AI agent",
      "A person approves risky steps",
      "Monitoring and fixes",
      "Quality re-check every quarter",
    ],
  },
  {
    id: "agents-growth",
    track: "agents",
    name: "Agent Growth",
    tagline: "A small team of agents that share what they know",
    monthly: 2500,
    yearly: 25000,
    setup: 7500,
    featured: true,
    badge: "★ BEST VALUE",
    features: [
      "Up to 3 AI agents sharing knowledge",
      "Approval rules for each step",
      "Monitoring and fixes",
      "Quality re-check every month",
      "Weekly report on what the agents did",
    ],
  },
  {
    id: "agents-enterprise",
    track: "agents",
    name: "Agent Enterprise",
    tagline: "Many agents working together, with security and an SLA",
    monthly: null,
    yearly: null,
    setup: null,
    features: [
      "Many agents working together",
      "Approval rules with an audit log",
      "Single sign-on and audit logs",
      "Response-time agreement",
      "Quality re-check every week",
      "Weekly report on what the agents did",
    ],
  },
];

export const consultantPlans: readonly ConsultantPlan[] = [
  ...automationPlans,
  ...agentPlans,
];

export function getConsultantPlan(id: string | null | undefined): ConsultantPlan | null {
  return consultantPlans.find((plan) => plan.id === id) ?? null;
}

export function consultantPlanContactHref(plan: ConsultantPlan): string {
  return `/contact?plan=${encodeURIComponent(plan.id)}`;
}
