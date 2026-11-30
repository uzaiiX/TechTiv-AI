import { describe, expect, it } from "vitest";
import { addMonthsUtc, nextRefillAt, planChangeBalance } from "@/lib/billing/credit-math";

describe("addMonthsUtc", () => {
  it("moves to the same day next month", () => {
    expect(addMonthsUtc(new Date("2026-03-10T00:00:00Z"), 1).toISOString()).toBe(
      "2026-04-10T00:00:00.000Z",
    );
  });

  it("clamps to the last day of a shorter month", () => {
    expect(addMonthsUtc(new Date("2026-01-31T00:00:00Z"), 1).toISOString()).toBe(
      "2026-02-28T00:00:00.000Z",
    );
  });
});

describe("nextRefillAt", () => {
  const start = new Date("2026-01-15T00:00:00Z");
  const end = new Date("2027-01-15T00:00:00Z");

  it("returns the next monthly boundary", () => {
    const next = nextRefillAt(start, new Date("2026-03-20T00:00:00Z"), end);
    expect(next?.toISOString()).toBe("2026-04-15T00:00:00.000Z");
  });

  it("returns null once the next boundary reaches the end of the year", () => {
    const next = nextRefillAt(start, new Date("2026-12-20T00:00:00Z"), end);
    expect(next).toBeNull();
  });
});

describe("planChangeBalance", () => {
  it("keeps spent credits when upgrading", () => {
    expect(planChangeBalance({ oldGranted: 5, newCredits: 20, remaining: 2 })).toEqual({
      granted: 20,
      remaining: 17,
    });
  });

  it("never goes below zero when downgrading", () => {
    expect(planChangeBalance({ oldGranted: 80, newCredits: 5, remaining: 10 })).toEqual({
      granted: 5,
      remaining: 0,
    });
  });
});
