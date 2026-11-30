/** Pure date and balance rules for plan credits. No database access here. */

/** Same day next month, clamped to the last day of a shorter month. */
export function addMonthsUtc(date: Date, months: number): Date {
  const result = new Date(date.getTime());
  const day = result.getUTCDate();
  result.setUTCDate(1);
  result.setUTCMonth(result.getUTCMonth() + months);
  const lastDay = new Date(
    Date.UTC(result.getUTCFullYear(), result.getUTCMonth() + 1, 0),
  ).getUTCDate();
  result.setUTCDate(Math.min(day, lastDay));
  return result;
}

/**
 * Next monthly refill for a yearly plan: the first monthly boundary after `now`.
 * Returns null when it falls on or after the end of the paid year,
 * because the renewal invoice gives the next credits.
 */
export function nextRefillAt(
  periodStart: Date,
  now: Date,
  periodEnd: Date | null,
): Date | null {
  let step = 1;
  let next = addMonthsUtc(periodStart, step);
  while (next.getTime() <= now.getTime()) {
    step += 1;
    next = addMonthsUtc(periodStart, step);
    if (step > 120) return null;
  }
  if (periodEnd && next.getTime() >= periodEnd.getTime()) return null;
  return next;
}

/** A customer moves to another plan mid-period: keep what they already spent. */
export function planChangeBalance(input: {
  oldGranted: number;
  newCredits: number;
  remaining: number;
}): { granted: number; remaining: number } {
  const spent = Math.max(0, input.oldGranted - input.remaining);
  return {
    granted: input.newCredits,
    remaining: Math.max(0, input.newCredits - spent),
  };
}
