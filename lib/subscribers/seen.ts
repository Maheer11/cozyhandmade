// When an admin last looked at the Subscribers page: a cookie holding only a
// time (milliseconds), sent only to /admin. Whoever uses the browser can edit
// it, so it is checked before use, and it only decides which people are marked
// "new". Browser-safe.

export const SEEN_COOKIE = "cozi_subscribers_seen";

export const DAY_MS = 24 * 60 * 60 * 1000;
/** With no usable cookie, people confirmed in the last 7 days are new. */
export const DEFAULT_WINDOW_MS = 7 * DAY_MS;

/** The time in the cookie, or null if it isn't a sensible past time. */
export function parseSeen(value: unknown, now: number): number | null {
  if (typeof value !== "string" || !/^\d{13}$/.test(value)) return null;
  const time = Number(value);
  // A minute's grace: two servers' clocks can differ a little.
  return time <= now + 60_000 ? time : null;
}

/** People confirmed after this time are new. */
export function newSince(value: unknown, now: number): Date {
  return new Date(parseSeen(value, now) ?? now - DEFAULT_WINDOW_MS);
}
