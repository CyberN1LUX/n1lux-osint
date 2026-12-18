/** Mock rate limit: the demo allows a fixed number of lookups per rolling window. */
export const RATE_LIMIT = 8;
export const RATE_WINDOW_MS = 60_000;

export type RateCheck = {
  allowed: boolean;
  /** Lookups left in the window after this check. */
  remaining: number;
  /** Seconds until the next lookup is allowed; 0 when allowed. */
  retryInSec: number;
  /** The lookup times still inside the window, including this one when allowed. */
  stamps: number[];
};

export function activeStamps(stamps: readonly number[], now: number): number[] {
  return stamps.filter((stamp) => now - stamp < RATE_WINDOW_MS);
}

export function checkRate(stamps: readonly number[], now: number): RateCheck {
  const active = activeStamps(stamps, now);
  if (active.length >= RATE_LIMIT) {
    const oldest = active[0] ?? now;
    return {
      allowed: false,
      remaining: 0,
      retryInSec: Math.max(1, Math.ceil((oldest + RATE_WINDOW_MS - now) / 1000)),
      stamps: active,
    };
  }
  const next = [...active, now];
  return { allowed: true, remaining: RATE_LIMIT - next.length, retryInSec: 0, stamps: next };
}
