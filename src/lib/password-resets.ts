import fs from "fs";
import path from "path";
import crypto from "crypto";
import { getCollection } from "./db";
import { jsonWritesAllowed } from "./data-mode";
import { log } from "./logger";

const FILE = path.join(process.cwd(), "src", "data", "password-resets.json");
const TTL_MS = 60 * 60 * 1000;

interface ResetEntry {
  tokenHash: string;
  customerId: string;
  email: string;
  expiresAt: number;
}

function hashToken(token: string): string {
  return crypto.createHash("sha256").update(token).digest("hex");
}

function load(): ResetEntry[] {
  try {
    if (!fs.existsSync(FILE)) return [];
    const parsed = JSON.parse(fs.readFileSync(FILE, "utf-8"));
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function save(entries: ResetEntry[]): void {
  if (!jsonWritesAllowed()) return;
  try {
    fs.mkdirSync(path.dirname(FILE), { recursive: true });
    fs.writeFileSync(FILE, JSON.stringify(entries, null, 2), "utf-8");
  } catch (err: any) {
    log.error("password-resets", err.message, { message: "password-resets save error" });
  }
}

export async function createPasswordReset(customerId: string, email: string): Promise<string> {
  const token = crypto.randomBytes(32).toString("hex");
  const tokenHash = hashToken(token);
  const expiresAt = Date.now() + TTL_MS;

  const col = await getCollection("password_resets");
  if (col) {
    await col.deleteMany({ $or: [{ customerId }, { expiresAt: { $lt: new Date() } }] });
    await col.insertOne({ tokenHash, customerId, email, expiresAt: new Date(expiresAt) });
    return token;
  }

  const now = Date.now();
  const entries = load().filter((e) => e.expiresAt > now && e.customerId !== customerId);
  entries.push({ tokenHash, customerId, email, expiresAt });
  save(entries);
  return token;
}

export async function consumePasswordReset(token: string): Promise<{ customerId: string; email: string } | null> {
  if (!token || typeof token !== "string") return null;
  const hash = hashToken(token);

  const col = await getCollection("password_resets");
  if (col) {
    const doc = await col.findOneAndDelete({ tokenHash: hash, expiresAt: { $gt: new Date() } });
    if (!doc) return null;
    return { customerId: String(doc.customerId), email: String(doc.email) };
  }

  const now = Date.now();
  const entries = load();
  const match = entries.find((e) => e.tokenHash === hash && e.expiresAt > now);
  if (!match) return null;
  save(entries.filter((e) => e.tokenHash !== hash && e.expiresAt > now));
  return { customerId: match.customerId, email: match.email };
}

export async function isPasswordResetValid(token: string): Promise<boolean> {
  if (!token) return false;
  const hash = hashToken(token);

  const col = await getCollection("password_resets");
  if (col) {
    const doc = await col.findOne({ tokenHash: hash, expiresAt: { $gt: new Date() } });
    return Boolean(doc);
  }

  const now = Date.now();
  return load().some((e) => e.tokenHash === hash && e.expiresAt > now);
}
