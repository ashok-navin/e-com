import crypto from "crypto";

/** scrypt password hashing. Stored format: "scrypt$<salt hex>$<hash hex>". */
const PREFIX = "scrypt$";

export function isHashed(stored: string | undefined | null): boolean {
  return typeof stored === "string" && stored.startsWith(PREFIX);
}

export function hashPassword(plain: string): string {
  const salt = crypto.randomBytes(16);
  const hash = crypto.scryptSync(plain, salt, 64);
  return `${PREFIX}${salt.toString("hex")}$${hash.toString("hex")}`;
}

/**
 * Compares a login attempt with the stored value.
 * Legacy plain-text values are still accepted once (callers should then re-hash via `needsRehash`).
 * An empty stored password NEVER matches, so accounts without a password cannot be logged into.
 */
export function verifyPassword(attempt: string, stored: string | undefined | null): boolean {
  if (!attempt || !stored) return false;

  if (isHashed(stored)) {
    const [, saltHex, hashHex] = stored.split("$");
    if (!saltHex || !hashHex) return false;
    const expected = Buffer.from(hashHex, "hex");
    const actual = crypto.scryptSync(attempt, Buffer.from(saltHex, "hex"), expected.length);
    return expected.length === actual.length && crypto.timingSafeEqual(expected, actual);
  }

  const a = Buffer.from(attempt);
  const b = Buffer.from(stored);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

export function needsRehash(stored: string | undefined | null): boolean {
  return !!stored && !isHashed(stored);
}
