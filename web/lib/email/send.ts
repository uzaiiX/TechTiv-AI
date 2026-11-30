import { Resend } from "resend";
import { callProvider } from "@/lib/providers";
import {
  agreementSentSubject,
  analysisReadySubject,
  buildAgreementSentHtml,
  buildAgreementSentText,
  buildAnalysisReadyHtml,
  buildAnalysisReadyText,
  buildMagicLinkHtml,
  buildMagicLinkText,
  buildServiceRequestHtml,
  buildServiceRequestText,
  magicLinkSubject,
  serviceRequestSubject,
  type AgreementSentEmailParams,
  type AnalysisReadyEmailParams,
  type MagicLinkEmailParams,
  type ServiceRequestEmailParams,
} from "@/lib/email/templates";

const FROM_EMAIL =
  process.env.RESEND_FROM_EMAIL ?? "TechTivAI <onboarding@resend.dev>";

function isEmailDryRun(): boolean {
  return (
    process.env.EMAIL_DRY_RUN === "true" ||
    !process.env.RESEND_API_KEY?.trim()
  );
}

async function deliverEmail(input: {
  to: string;
  subject: string;
  html: string;
  text: string;
}): Promise<{ id: string }> {
  if (isEmailDryRun()) {
    console.log(
      `[email dry-run] to=${input.to} subject="${input.subject}"`,
    );
    return { id: "dry-run" };
  }

  const resend = new Resend(process.env.RESEND_API_KEY);
  const result = await resend.emails.send({
    from: FROM_EMAIL,
    to: input.to,
    subject: input.subject,
    html: input.html,
    text: input.text,
  });

  if (result.error) {
    throw new Error(result.error.message);
  }

  return { id: result.data?.id ?? "unknown" };
}

/** Analysis-ready emails are pipeline-related — go through callProvider. */
export async function sendAnalysisReadyEmail(
  params: AnalysisReadyEmailParams,
): Promise<{ id: string }> {
  if (isEmailDryRun()) {
    console.log(
      `[email dry-run] analysis-ready to=${params.to} domain=${params.domain}`,
    );
    return { id: "dry-run" };
  }

  return callProvider({
    provider: "resend",
    endpoint: "emails/analysis-ready",
    analysisId: params.analysisId,
    costEstimateUSD: 0.001,
    creditsOrTokens: 1,
    fn: async () =>
      deliverEmail({
        to: params.to,
        subject: analysisReadySubject(params.domain),
        html: buildAnalysisReadyHtml(params),
        text: buildAnalysisReadyText(params),
      }),
  });
}

/**
 * Magic-link sign-in emails are auth bootstrap (no Analysis row).
 * Uses Resend directly; analysis-ready notifications use callProvider above.
 */
export async function sendMagicLinkEmail(
  params: MagicLinkEmailParams,
): Promise<{ id: string }> {
  return deliverEmail({
    to: params.to,
    subject: magicLinkSubject(),
    html: buildMagicLinkHtml(params),
    text: buildMagicLinkText(params),
  });
}

/**
 * Internal admin alert for a new "Build This With TechTivAI" request.
 * Best-effort — callers should not fail lead creation if this throws.
 */
export async function sendServiceRequestNotification(
  to: string,
  params: ServiceRequestEmailParams,
): Promise<{ id: string }> {
  return deliverEmail({
    to,
    subject: serviceRequestSubject(params),
    html: buildServiceRequestHtml(params),
    text: buildServiceRequestText(params),
  });
}

/** Best-effort. A failed mail must not fail the Stripe webhook. */
export async function sendPaymentReceivedEmail(input: {
  to: string;
  continueUrl: string;
}): Promise<{ id: string }> {
  const text = [
    "Payment received.",
    "Your next website analysis can start now.",
    input.continueUrl,
  ].join("\n");
  return deliverEmail({
    to: input.to,
    subject: "Payment received — you can start the next analysis",
    text,
    html: `<p>Payment received.</p><p>Your next website analysis can start now.</p><p><a href="${input.continueUrl}">Return to your analysis</a></p>`,
  });
}

/** Best-effort. Sending the agreement record should still succeed if mail fails. */
export async function sendAgreementDocumentEmail(
  params: AgreementSentEmailParams,
): Promise<{ id: string }> {
  return deliverEmail({
    to: params.to,
    subject: agreementSentSubject(params.documentNumber),
    html: buildAgreementSentHtml(params),
    text: buildAgreementSentText(params),
  });
}

/** Best-effort. Sending the FSD record should still succeed if mail fails. */
export async function sendFsdDocumentEmail(
  params: AgreementSentEmailParams,
): Promise<{ id: string }> {
  return deliverEmail({
    to: params.to,
    subject: agreementSentSubject(params.documentNumber),
    html: buildAgreementSentHtml({
      ...params,
      portalCtaLabel: params.portalCtaLabel ?? "Open specifications",
    }),
    text: buildAgreementSentText(params),
  });
}
