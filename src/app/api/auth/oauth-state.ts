import crypto from "crypto";

/** Short-lived httpOnly cookie holding the Google OAuth `state` (set by /api/auth/google, checked by the callback). */
export const GOOGLE_OAUTH_STATE_COOKIE = "drbeepys_oauth_state";

/** Constant-time comparison of the returned `state` with the cookie value. */
export function oauthStateMatches(returned: string | null, expected: string | undefined): boolean {
  if (!returned || !expected) return false;
  const a = Buffer.from(returned);
  const b = Buffer.from(expected);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}
