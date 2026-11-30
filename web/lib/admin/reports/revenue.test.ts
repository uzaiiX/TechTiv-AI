import { describe, expect, it } from "vitest";
import { centsToUsd, formatUsd, monthKey } from "@/lib/admin/reports/types";

describe("revenue helpers", () => {
  it("converts cents without float drift in display", () => {
    expect(centsToUsd(500)).toBe(5);
    expect(centsToUsd(199)).toBe(1.99);
    expect(formatUsd(500)).toBe("$5.00");
    expect(formatUsd(0)).toBe("$0.00");
  });

  it("builds month keys", () => {
    expect(monthKey(new Date(2026, 10, 28))).toBe("2026-11");
  });

  it("nets refunds conceptually", () => {
    const blueprintCents = 500;
    const planCents = 4900;
    const refundCents = 500;
    const net = blueprintCents + planCents - refundCents;
    expect(formatUsd(net)).toBe("$49.00");
  });
});
