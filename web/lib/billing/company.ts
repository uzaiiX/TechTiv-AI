/** Issuer details for branded invoices. Fill real values when the manager confirms. */

export type BillingCompany = {
  name: string;
  addressLines: string[];
  email: string;
  taxId: string | null;
  website: string;
};

export function billingCompany(): BillingCompany {
  const name =
    process.env.BILLING_COMPANY_NAME?.trim() || "TechTivAI";
  const address =
    process.env.BILLING_COMPANY_ADDRESS?.trim() ||
    "71-75 Shelton Street|Covent Garden|London WC2H 9JQ|United Kingdom";
  const email =
    process.env.BILLING_COMPANY_EMAIL?.trim() || "billing@techtivai.com";
  const taxId = process.env.BILLING_COMPANY_TAX_ID?.trim() || null;
  const website =
    process.env.NEXT_PUBLIC_APP_URL?.trim().replace(/\/$/, "") ||
    "https://techtivai.com";

  return {
    name,
    addressLines: address.split(/\n|;|\|/).map((line) => line.trim()).filter(Boolean),
    email,
    taxId,
    website,
  };
}
