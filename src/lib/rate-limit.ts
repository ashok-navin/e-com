import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { getCollection } from "./db";
import { log } from "./logger";

/** Small in-memory sliding-window limiter (per server process). Used without a database, or as a fallback. */
const buckets = new Map<string, number[]>();

export function clientIp(req: NextRequest): string {
  const real = req.headers.get("x-real-ip")?.trim();
  if (real) return real;

  const fwd = req.headers.get("x-forwarded-for");
  if (fwd) {
    const parts = fwd
      .split(",")
      .map((p) => p.trim())
      .filter(Boolean);
    if (parts.length) {
      const hops = Math.max(1, parseInt(process.env.TRUST_PROXY || "1", 10) || 1);
      return parts[Math.max(0, parts.length - hops)];
    }
  }
  return "local";
}

function bucketKey(req: NextRequest, name: string, extraKey: string): string {
  const key = `${name}:${clientIp(req)}:${extraKey}`;
  if (key.length <= 200) return key;
  const digest = crypto.createHash("sha256").update(extraKey).digest("hex");
  return `${name}:${clientIp(req).slice(0, 100)}:${digest}`;
}

function tooMany(retryAfterSeconds: number): NextResponse {
  const retryAfter = Math.max(1, Math.ceil(retryAfterSeconds));
  return NextResponse.json(
    { success: false, error: `Too many attempts. Please try again in ${Math.ceil(retryAfter / 60)} minute(s).` },
    { status: 429, headers: { "Retry-After": String(retryAfter) } }
  );
}

function memoryLimit(key: string, max: number, windowMs: number): NextResponse | null {
  const now = Date.now();
  const hits = (buckets.get(key) || []).filter((t) => now - t < windowMs);

  if (hits.length >= max) {
    buckets.set(key, hits);
    return tooMany((windowMs - (now - hits[0])) / 1000);
  }

  hits.push(now);
  buckets.set(key, hits);

  if (buckets.size > 5000) {
    for (const [k, v] of buckets) {
      if (v.every((t) => now - t > windowMs)) buckets.delete(k);
    }
  }
  return null;
}

export function rateLimit(
  req: NextRequest,
  name: string,
  max: number,
  windowMs: number,
  extraKey = ""
): NextResponse | null {
  return memoryLimit(bucketKey(req, name, extraKey), max, windowMs);
}

export async function rateLimitAsync(
  req: NextRequest,
  name: string,
  max: number,
  windowMs: number,
  extraKey = ""
): Promise<NextResponse | null> {
  const key = bucketKey(req, name, extraKey);
  const col = await getCollection("rate_limit_hits");
  if (!col) return memoryLimit(key, max, windowMs);

  try {
    const now = new Date();
    const cutoff = new Date(now.getTime() - windowMs);
    const recent = await col
      .find({ bucket: key, hitAt: { $gt: cutoff } })
      .sort({ hitAt: 1 })
      .toArray();

    if (recent.length >= max) {
      const oldest = new Date(recent[0].hitAt).getTime();
      const age = now.getTime() - oldest;
      return tooMany((windowMs - age) / 1000);
    }

    await col.insertOne({ bucket: key, hitAt: now });

    if (Math.random() < 0.01) {
      const dayAgo = new Date(now.getTime() - 24 * 60 * 60 * 1000);
      col.deleteMany({ hitAt: { $lt: dayAgo } }).catch((err) => {
        log.error("rate-limit", err instanceof Error ? err.message : err, { message: "[rate-limit] cleanup failed" });
      });
    }
    return null;
  } catch (err) {
    log.error("rate-limit", err instanceof Error ? err.message : err, { message: "[rate-limit] database limiter failed, using in-memory fallback" });
    return memoryLimit(key, max, windowMs);
  }
}

export function resetRateLimit(req: NextRequest, name: string, extraKey = ""): void {
  const key = bucketKey(req, name, extraKey);
  buckets.delete(key);
  getCollection("rate_limit_hits")
    .then((col) => {
      if (col) return col.deleteMany({ bucket: key });
    })
    .catch((err) => {
      log.error("rate-limit", err instanceof Error ? err.message : err, { message: "[rate-limit] reset failed" });
    });
}
