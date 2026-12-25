import fs from "fs";
import path from "path";
import crypto from "crypto";
import { AdminRole, normalizeRole } from "./permissions";

/**
 * Signed, httpOnly cookie sessions for the admin panel and for customers.
 * Token format: base64url(JSON payload) + "." + base64url(HMAC-SHA256).
 */

export const ADMIN_COOKIE = "drbeepys_admin_session";
export const CUSTOMER_COOKIE = "drbeepys_customer_session";

const ADMIN_TTL_SECONDS = 60 * 60 * 12; // 12 hours
const CUSTOMER_TTL_SECONDS = 60 * 60 * 24 * 30; // 30 days

const SECRET_FILE = path.join(process.cwd(), "src", "data", "session-secret.txt");
let cachedSecret: string | null = null;

/** SESSION_SECRET from the environment (required in production); in development a random secret persisted next to the data files. */
function getSecret(): string {
  if (cachedSecret) return cachedSecret;
  const fromEnv = process.env.SESSION_SECRET;
  if (process.env.NODE_ENV === "production") {
    // Production must use a managed secret: a file-based secret is lost on redeploy and can leak in deploy archives
    if (!fromEnv || fromEnv.length < 32) {
      throw new Error(
        "SESSION_SECRET is missing or shorter than 32 characters. Set it in the server environment before starting in production."
      );
    }
    cachedSecret = fromEnv;
    return cachedSecret;
  }
  if (fromEnv && fromEnv.length >= 16) {
    cachedSecret = fromEnv;
    return cachedSecret;
  }
  // Local development only: generate and persist a random secret next to the data files
  try {
    if (fs.existsSync(SECRET_FILE)) {
      const existing = fs.readFileSync(SECRET_FILE, "utf-8").trim();
      if (existing.length >= 32) {
        cachedSecret = existing;
        return cachedSecret;
      }
    }
    const generated = crypto.randomBytes(48).toString("hex");
    fs.mkdirSync(path.dirname(SECRET_FILE), { recursive: true });
    fs.writeFileSync(SECRET_FILE, generated, "utf-8");
    cachedSecret = generated;
    return cachedSecret;
  } catch {
    // Read-only filesystem: sessions simply won't survive a restart
    cachedSecret = crypto.randomBytes(48).toString("hex");
    return cachedSecret;
  }
}

function b64url(input: Buffer | string): string {
  return Buffer.from(input).toString("base64url");
}

function sign(data: string): string {
  return crypto.createHmac("sha256", getSecret()).update(data).digest("base64url");
}

/**
 * Signed access token for one order (used in the order page link shown after checkout and in emails),
 * so guests can view their order without an account. Not guessable without SESSION_SECRET.
 */
export function orderAccessToken(orderId: string): string {
  return crypto.createHmac("sha256", getSecret()).update(`order:${orderId}`).digest("base64url").slice(0, 32);
}

/** Short HMAC tag binding a value to a purpose (e.g. a push-click link to one attempt). Not guessable without SESSION_SECRET. */
export function purposeToken(purpose: string, value: string): string {
  return crypto.createHmac("sha256", getSecret()).update(`${purpose}:${value}`).digest("base64url").slice(0, 24);
}

export function verifyPurposeToken(purpose: string, value: string, token: unknown): boolean {
  if (typeof token !== "string" || !token) return false;
  const a = Buffer.from(purposeToken(purpose, value));
  const b = Buffer.from(token);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

export function verifyOrderAccessToken(orderId: string, token: string | null | undefined): boolean {
  if (!token) return false;
  const a = Buffer.from(orderAccessToken(orderId));
  const b = Buffer.from(String(token));
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

export interface SessionPayload {
  role: "admin" | "customer";
  sub: string; // admin email or customer id
  email?: string;
  /** Admin role (admin sessions only). Role changes take effect at the next sign-in (max 12 h). */
  adminRole?: AdminRole;
  exp: number; // unix seconds
}

export function createToken(role: SessionPayload["role"], sub: string, email?: string, adminRole?: AdminRole): string {
  const ttl = role === "admin" ? ADMIN_TTL_SECONDS : CUSTOMER_TTL_SECONDS;
  const payload: SessionPayload = {
    role,
    sub,
    email,
    ...(role === "admin" ? { adminRole: adminRole ?? "owner" } : {}),
    exp: Math.floor(Date.now() / 1000) + ttl,
  };
  const body = b64url(JSON.stringify(payload));
  return `${body}.${sign(body)}`;
}

export function verifyToken(token: string | undefined | null): SessionPayload | null {
  if (!token) return null;
  const [body, sig] = token.split(".");
  if (!body || !sig) return null;

  const expected = sign(body);
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;

  try {
    const payload = JSON.parse(Buffer.from(body, "base64url").toString("utf-8")) as SessionPayload;
    if (!payload.exp || payload.exp < Math.floor(Date.now() / 1000)) return null;
    if (payload.role !== "admin" && payload.role !== "customer") return null;
    return payload;
  } catch {
    return null;
  }
}

export function cookieOptions(role: SessionPayload["role"]) {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: role === "admin" ? ADMIN_TTL_SECONDS : CUSTOMER_TTL_SECONDS,
  };
}

interface CookieReader {
  cookies: { get(name: string): { value: string } | undefined };
}

export function getAdminSession(req: CookieReader): SessionPayload | null {
  const s = verifyToken(req.cookies.get(ADMIN_COOKIE)?.value);
  if (!s || s.role !== "admin") return null;
  // Sessions issued before roles existed belong to the single original admin (the Owner)
  return { ...s, adminRole: s.adminRole ? normalizeRole(s.adminRole) : "owner" };
}

export function getCustomerSession(req: CookieReader): SessionPayload | null {
  const s = verifyToken(req.cookies.get(CUSTOMER_COOKIE)?.value);
  return s && s.role === "customer" ? s : null;
}
