import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { closeBrowser } from "./browser.js";
import { renderDocumentPdf } from "./render.js";

afterAll(async () => {
  await closeBrowser();
});

describe("renderDocumentPdf blueprint", () => {
  it("renders a Unicode blueprint PDF with cover content", async () => {
    const { bytes, filename } = await renderDocumentPdf({
      type: "blueprint",
      payload: {
        analysisId: "analysis_test_unicode_001",
        domain: "مثال.example",
        leadEmail: "عمر@example.com",
        generatedAt: "2026-11-18T00:00:00.000Z",
        appBaseUrl: "http://localhost:3000",
        report: {
          version: "2.0",
          generatedAt: "2026-11-18T00:00:00.000Z",
          coverage: {
            score: 72,
            status: "partial",
            covered: ["site", "stack"],
            missing: ["finance"],
            evidenceCount: 4,
          },
          businessProfile: {
            summary: "A local services business with Arabic branding",
            industry: "home services",
            teamSize: "8-15",
            operatingModel: "field + office",
          },
          executiveSummary:
            "فريق العمل يحتاج أتمتة للمواعيد والمتابعة. The team needs booking automation.",
          scorecard: [
            {
              dimension: "Digital presence",
              score: 64,
              rationale: "Site loads, but conversion paths are thin.",
              evidenceRefs: ["e1"],
            },
            {
              dimension: "Operations",
              score: 48,
              rationale: "Manual scheduling creates delays.",
              evidenceRefs: ["e2"],
            },
          ],
          findings: [
            {
              title: "Manual booking friction",
              category: "operations",
              severity: "high",
              summary: "Staff re-enter the same request across WhatsApp and email.",
              evidenceRefs: ["e2"],
            },
            {
              title: "Weak follow-up",
              category: "sales",
              severity: "medium",
              summary: "Quotes expire without automated reminders.",
              evidenceRefs: ["e3"],
            },
            {
              title: "Scattered tools",
              category: "stack",
              severity: "low",
              summary: "CRM and calendar are disconnected.",
              evidenceRefs: ["e4"],
            },
          ],
          competitors: [
            {
              name: "Rival Co",
              positioning: "Offers online booking and same-day confirmations.",
              verified: true,
              evidenceRefs: ["e5"],
            },
          ],
          opportunities: [
            {
              title: "Booking agent",
              outcome: "Confirm appointments without staff typing.",
              workflow: "Lead → qualify → book → confirm",
              type: "ai_agent",
              impact: "high",
              effort: "medium",
              integrations: ["Google Calendar", "WhatsApp"],
              evidenceRefs: ["e2"],
            },
            {
              title: "Quote follow-up automation",
              outcome: "Recover stalled quotes automatically.",
              workflow: "Quote sent → wait → remind → escalate",
              type: "automation_opportunity",
              impact: "high",
              effort: "low",
              integrations: ["CRM"],
              evidenceRefs: ["e3"],
            },
          ],
          stackArchitecture: [
            {
              layer: "Scheduling",
              recommendation: "Calendar + booking agent",
              reason: "Removes double entry for field jobs.",
              evidenceRefs: ["e2"],
            },
          ],
          currentTechStack: [
            {
              category: "CRM",
              tool: "Sheets",
              notes: "Shared spreadsheet for leads",
            },
          ],
          socialGrowth: [],
          recommendedServices: [
            {
              problem: "Manual booking",
              service: "Booking agent build",
              techStack: ["n8n", "WhatsApp Cloud API"],
              estimatedScope: "MVP booking + confirmation",
              estimatedTimelineWeeks: 4,
              ctaLabel: "Request this build",
            },
          ],
          roadmap: [
            {
              phase: "Foundation",
              objective: "Connect calendar and lead capture",
              deliverables: ["Calendar sync", "Lead form"],
              dependencies: [],
              estimatedWeeks: 2,
            },
            {
              phase: "Automation",
              objective: "Launch booking agent",
              deliverables: ["Agent", "Confirmations"],
              dependencies: ["Foundation"],
              estimatedWeeks: 2,
            },
          ],
          risks: ["WhatsApp API approval delay"],
          assumptions: ["Staff can adopt calendar invites"],
          unknowns: ["Exact monthly lead volume"],
          confidence: {
            level: "medium",
            rationale: "Public site evidence only",
          },
          pricing: {
            engineVersion: "1",
            costEstimateUSD: 8000,
            timelineWeeks: 4,
            range: { lowUSD: 6000, highUSD: 10000 },
            lineItems: [{ label: "Build", amountUSD: 8000 }],
            assumptions: ["Single workflow"],
          },
        },
      },
    });

    expect(filename).toContain("techtivai");
    expect(bytes.subarray(0, 4).toString("utf8")).toBe("%PDF");
    expect(bytes.length).toBeGreaterThan(20_000);

    const out = join(process.cwd(), "assets", "sample-blueprint.pdf");
    writeFileSync(out, bytes);
  }, 90_000);
});

const company = {
  name: "TechTivAI",
  addressLines: ["Address on file"],
  email: "billing@techtivai.com",
  taxId: null as string | null,
  website: "http://localhost:3000",
};

describe("renderDocumentPdf invoice", () => {
  it("renders a paid invoice PDF", async () => {
    const { bytes, filename } = await renderDocumentPdf({
      type: "invoice",
      payload: {
        number: "INV-2026-0001",
        status: "Paid",
        email: "buyer@example.com",
        customerName: null,
        currency: "usd",
        amountCents: 500,
        taxCents: 0,
        subtotalCents: 500,
        lineItems: [
          {
            description: "TechTivAI blueprint analysis — example.com",
            quantity: 1,
            unitAmountCents: 500,
            amountCents: 500,
          },
        ],
        periodStart: null,
        periodEnd: null,
        paidAt: "2026-11-19T00:00:00.000Z",
        issuedAt: "2026-11-19T00:00:00.000Z",
        paymentMethodLabel: "Visa ····4242",
        stripeInvoiceId: null,
        stripePaymentIntentId: "pi_test",
        memo: "One-time charge for one extra website analysis.",
        planName: null,
        domain: "example.com",
        manageUrl: "http://localhost:3000/dashboard/billing",
        company,
      },
    });

    expect(filename).toBe("INV-2026-0001.pdf");
    expect(bytes.subarray(0, 4).toString("utf8")).toBe("%PDF");
    expect(bytes.length).toBeGreaterThan(5_000);

    writeFileSync(join(process.cwd(), "assets", "sample-invoice.pdf"), bytes);
  }, 90_000);
});

describe("renderDocumentPdf nda", () => {
  it("renders an NDA PDF", async () => {
    const { bytes, filename } = await renderDocumentPdf({
      type: "nda",
      payload: {
        number: "NDA-2026-0001",
        status: "DRAFT",
        issuedAt: "2026-11-21T00:00:00.000Z",
        effectiveDate: "2026-11-21T00:00:00.000Z",
        partyName: "Example Client Ltd",
        partyEmail: "client@example.com",
        partyAddress: "London, UK",
        documentTitle: "Mutual Non-Disclosure Agreement",
        sections: [
          {
            heading: "1. Purpose",
            body: "Evaluating a potential business relationship.",
          },
          {
            heading: "2. Confidential Information",
            body: "Non-public business and technical information.",
          },
          {
            heading: "3. Governing law",
            body: "This agreement is governed by the laws of England and Wales.",
          },
        ],
        footerNote:
          "Sign offline and return the signed PDF to TechTivAI.",
        portalUrl: "http://localhost:3000/dashboard/agreements",
        company,
      },
    });

    expect(filename).toBe("NDA-2026-0001.pdf");
    expect(bytes.subarray(0, 4).toString("utf8")).toBe("%PDF");
    expect(bytes.length).toBeGreaterThan(5_000);
    writeFileSync(join(process.cwd(), "assets", "sample-nda.pdf"), bytes);
  }, 90_000);
});

describe("renderDocumentPdf agreement", () => {
  it("renders a services agreement PDF", async () => {
    const { bytes, filename } = await renderDocumentPdf({
      type: "agreement",
      payload: {
        number: "AGR-2026-0001",
        status: "DRAFT",
        issuedAt: "2026-11-21T00:00:00.000Z",
        effectiveDate: "2026-11-21T00:00:00.000Z",
        partyName: "Example Client Ltd",
        partyEmail: "client@example.com",
        partyAddress: "London, UK",
        documentTitle: "Services Agreement",
        planName: "Growth",
        sections: [
          {
            heading: "1. Scope",
            body: "Deliver the Growth automation package.",
          },
          {
            heading: "2. Fees and payment",
            body: "Fees: $999/month.\nSetup: $2000 setup.",
          },
          {
            heading: "3. Governing law",
            body: "This agreement is governed by the laws of England and Wales.",
          },
        ],
        footerNote:
          "Sign offline and return the signed PDF to TechTivAI.",
        portalUrl: "http://localhost:3000/dashboard/agreements",
        company,
      },
    });

    expect(filename).toBe("AGR-2026-0001.pdf");
    expect(bytes.subarray(0, 4).toString("utf8")).toBe("%PDF");
    expect(bytes.length).toBeGreaterThan(5_000);
    writeFileSync(join(process.cwd(), "assets", "sample-agreement.pdf"), bytes);
  }, 90_000);
});

describe("renderDocumentPdf subscriber_package", () => {
  it("renders a plan confirmation PDF", async () => {
    const { bytes, filename } = await renderDocumentPdf({
      type: "subscriber_package",
      payload: {
        number: "PKG-2026-0001",
        email: "buyer@example.com",
        issuedAt: "2026-11-19T00:00:00.000Z",
        periodStart: "2026-11-19T00:00:00.000Z",
        periodEnd: "2026-12-19T00:00:00.000Z",
        amountCents: 1900,
        currency: "usd",
        planKey: "solo",
        planName: "Solo",
        interval: "month",
        creditsPerPeriod: 5,
        seats: 1,
        features: [
          "5 full blueprints every month",
          "AI consultant chat",
          "PDF download",
        ],
        yearlySavingsCents: null,
        monthsFreeOnYearly: 2,
        manageUrl: "http://localhost:3000/dashboard/billing",
        memo: "Welcome — your TechTivAI plan is active.",
        company,
      },
    });

    expect(filename).toBe("PKG-2026-0001.pdf");
    expect(bytes.subarray(0, 4).toString("utf8")).toBe("%PDF");
    expect(bytes.length).toBeGreaterThan(5_000);

    writeFileSync(join(process.cwd(), "assets", "sample-package.pdf"), bytes);
  }, 90_000);
});

describe("renderDocumentPdf fsd", () => {
  it("renders a functional specification PDF", async () => {
    const { bytes, filename } = await renderDocumentPdf({
      type: "fsd",
      payload: {
        number: "FSD-2026-0001",
        status: "DRAFT",
        issuedAt: "2026-11-26T00:00:00.000Z",
        effectiveDate: "2026-11-26T00:00:00.000Z",
        partyName: "Example Client Ltd",
        partyEmail: "client@example.com",
        partyAddress: "London, UK",
        documentTitle: "Functional Specification Document",
        projectName: "Booking automation",
        purpose: "Define build-ready behaviour for booking automation.",
        scope: "Initial delivery of intake, booking, and confirmation flows.",
        roles: [
          { role: "Client admin", canDo: "Configure settings and approve work." },
          { role: "End user", canDo: "Complete booking workflows." },
        ],
        requirements: [
          {
            id: "FR-1",
            name: "Create booking",
            priority: "must",
            behavior: "Users can create a booking with date, service, and contact details.",
            inputs: "Authenticated session and booking form fields.",
            outputs: "Persisted booking and confirmation screen.",
            rules: "Validate required fields; prevent double booking of the same slot.",
          },
        ],
        screens: [
          {
            name: "Booking form",
            purpose: "Capture booking details",
            states: "empty, loading, populated, error",
          },
        ],
        dataModel: [
          {
            entity: "Booking",
            fields: "id: uuid, status: text, startsAt: datetime",
            relationships: "belongs to Client",
          },
        ],
        nfrs: ["Pages load in under 3 seconds on broadband."],
        integrations: [
          { system: "Calendar", dataFlow: "Push confirmed bookings to calendar." },
        ],
        outOfScope: ["Native mobile apps."],
        assumptions: ["Client provides timely feedback."],
        openQuestions: ["Which calendar provider is preferred?"],
        footerNote: "Sign offline and return the signed PDF to TechTivAI.",
        portalUrl: "http://localhost:3000/dashboard/fsds",
        company,
      },
    });

    expect(filename).toBe("FSD-2026-0001.pdf");
    expect(bytes.subarray(0, 4).toString("utf8")).toBe("%PDF");
    expect(bytes.length).toBeGreaterThan(5_000);
    writeFileSync(join(process.cwd(), "assets", "sample-fsd.pdf"), bytes);
  }, 90_000);
});

describe("renderDocumentPdf admin_report", () => {
  it("renders a branded tabular admin report PDF", async () => {
    const { bytes, filename } = await renderDocumentPdf({
      type: "admin_report",
      payload: {
        number: "RPT-blueprints-2026-11-28",
        title: "Blueprints",
        description: "Analysis runs by status, duration, failures, and unlocks.",
        footnote: "Provider failures counted from tool usage logs.",
        generatedAt: new Date().toISOString(),
        periodLabel: "2026-11-01 → 2026-11-28",
        summary: [
          { label: "Runs", value: 13 },
          { label: "Done", value: 9 },
          { label: "Failed", value: 1 },
        ],
        columns: [
          { key: "domain", label: "Domain" },
          { key: "status", label: "Status" },
          { key: "client", label: "Client" },
        ],
        rows: [
          {
            domain: "example.com",
            status: "DONE",
            client: "ops@example.com",
          },
          {
            domain: "acme.co",
            status: "FAILED",
            client: "hello@acme.co",
          },
        ],
        company,
      },
    });

    expect(filename).toBe("RPT-blueprints-2026-11-28.pdf");
    expect(bytes.subarray(0, 4).toString("utf8")).toBe("%PDF");
    expect(bytes.length).toBeGreaterThan(3_000);
    writeFileSync(
      join(process.cwd(), "assets", "sample-admin-report.pdf"),
      bytes,
    );
  }, 90_000);
});
