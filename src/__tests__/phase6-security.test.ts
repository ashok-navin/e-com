import fs from "fs";
import path from "path";
import { describe, expect, it, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";

const ROOT = path.resolve(__dirname, "../..");

describe("Secret scan", () => {
  it("finds no credentials in the project and runtime secret files are excluded", async () => {
    const { runScan } = await import("../../scripts/secret-scan.mjs");
    expect(runScan(ROOT)).toEqual([]);
  });

  it("detects real-looking secrets but ignores obvious fixtures", async () => {
    const { scanText } = await import("../../scripts/secret-scan.mjs");
    const live = "rzp_" + "live_" + "AbCdEf1234567890";
    const openai = "sk-" + "proj-" + "A1b2C3d4E5f6G7h8I9j0K1l2M3n4";
    const dbUrl = "postgres://admin:" + "S3cretPassw0rd@db.prod-host.com:5432/app";
    expect(scanText(`const k = "${live}";`, "x.ts").map((h: { kind: string }) => h.kind)).toEqual(["Razorpay live key"]);
    expect(scanText(openai, "x.ts")).toHaveLength(1);
    expect(scanText(dbUrl, "x.ts")).toHaveLength(1);
    expect(scanText("-----BEGIN " + "PRIVATE KEY-----", "x.pem")).toHaveLength(1);
    expect(scanText("SESSION_SECRET=" + "q8Zr2LmX0pVt7Ke1", ".env")).toHaveLength(1);
    // fixtures and local databases are fine
    expect(scanText('OPENAI_API_KEY = "sk-test-dummy-never-sent-anywhere"', "t.ts")).toEqual([]);
    expect(scanText("postgres://postgres:x@127.0.0.1:5435/postgres", "t.ts")).toEqual([]);
    expect(scanText("postgres://user:longpassword@localhost:5432/db", "t.ts")).toEqual([]);
  });
});

describe("Security headers", () => {
  beforeEach(() => {
    vi.resetModules();
    vi.unstubAllEnvs();
  });

  async function headersFor(nodeEnv: string) {
    vi.stubEnv("NODE_ENV", nodeEnv);
    const mod = await import("../../next.config.mjs");
    const rules = await mod.default.headers!();
    const all = rules.find((r: { source: string }) => r.source === "/:path*")!;
    return Object.fromEntries(all.headers.map((h: { key: string; value: string }) => [h.key, h.value]));
  }

  it("sends the protective headers on every route", async () => {
    const h = await headersFor("development");
    expect(h["X-Content-Type-Options"]).toBe("nosniff");
    expect(h["X-Frame-Options"]).toBe("DENY");
    expect(h["Referrer-Policy"]).toBe("strict-origin-when-cross-origin");
    expect(h["Permissions-Policy"]).toMatch(/camera=\(\)/);
    expect(h["Content-Security-Policy"]).toContain("frame-ancestors 'none'");
    expect(h["Content-Security-Policy-Report-Only"]).toContain("object-src 'none'");
    expect(h["Strict-Transport-Security"]).toBeUndefined(); // never on plain-http local dev
  });

  it("adds HSTS in production", async () => {
    const h = await headersFor("production");
    expect(h["Strict-Transport-Security"]).toMatch(/max-age=31536000/);
  });
});

describe("Rate limiter", () => {
  const req = (headers: Record<string, string> = {}) => new NextRequest("http://localhost/api/x", { headers });

  beforeEach(() => vi.unstubAllEnvs());

  it("uses the proxy-set address, never a client-forged one", async () => {
    const { clientIp } = await import("../lib/rate-limit");
    expect(clientIp(req({ "x-real-ip": "203.0.113.9", "x-forwarded-for": "1.1.1.1" }))).toBe("203.0.113.9");
    // the right-most X-Forwarded-For entry is the one our proxy appended
    expect(clientIp(req({ "x-forwarded-for": "6.6.6.6, 203.0.113.7" }))).toBe("203.0.113.7");
    vi.stubEnv("TRUST_PROXY", "2");
    expect(clientIp(req({ "x-forwarded-for": "6.6.6.6, 198.51.100.4, 10.0.0.1" }))).toBe("198.51.100.4");
    expect(clientIp(req())).toBe("local");
  });

  it("returns 429 with Retry-After after the limit, per caller and per key", async () => {
    const { rateLimit } = await import("../lib/rate-limit");
    const name = `t-${Date.now()}`;
    const a = req({ "x-real-ip": "203.0.113.20" });
    for (let i = 0; i < 3; i++) expect(rateLimit(a, name, 3, 60_000)).toBeNull();
    const blocked = rateLimit(a, name, 3, 60_000)!;
    expect(blocked.status).toBe(429);
    expect(Number(blocked.headers.get("Retry-After"))).toBeGreaterThan(0);
    // another caller, or the same caller for another account key, is not affected
    expect(rateLimit(req({ "x-real-ip": "203.0.113.21" }), name, 3, 60_000)).toBeNull();
    expect(rateLimit(a, name, 3, 60_000, "other@example.test")).toBeNull();
  });

  it("is applied to every public route that changes data", () => {
    const middleware = fs.readFileSync(path.join(ROOT, "src/middleware.ts"), "utf8");
    const list = (name: string) => {
      const m = middleware.match(new RegExp(`const ${name} = \\[([\\s\\S]*?)\\];`));
      return m ? [...m[1].matchAll(/"(\/api\/[^"]+)"/g)].map((x) => x[1]) : [];
    };
    const routes = new Set([...list("PUBLIC_POST"), ...list("PUBLIC_PUT"), ...list("PUBLIC_DELETE")]);
    // Authenticated by a provider signature / secret, or harmless: no per-IP limit by design
    const exempt = new Set([
      "/api/razorpay-webhook", // Razorpay HMAC
      "/api/webhooks/whatsapp", // Meta HMAC; receipts arrive in bursts
      "/api/cron/notifications", // CRON_SECRET or admin session
      "/api/customers/logout",
      "/api/admin/logout",
      "/api/customers/addresses", // requires a customer session; owner-only rows
    ]);
    const missing: string[] = [];
    for (const r of routes) {
      if (exempt.has(r)) continue;
      const file = path.join(ROOT, "src/app", r, "route.ts");
      if (!fs.existsSync(file) || !/rateLimit(Async)?\(/.test(fs.readFileSync(file, "utf8"))) missing.push(r);
    }
    expect(missing).toEqual([]);
  });
});

describe("Structured logging", () => {
  it("never logs secrets and masks personal data", async () => {
    const { redact, scrubText } = await import("../lib/logger");
    const out = redact({
      orderId: "DB-261201-ABCDE",
      password: "hunter2-secret",
      headers: { authorization: "Bearer abc", cookie: "drbeepys_admin_session=xyz" },
      apiKey: "sk-live-123",
      note: "Customer asha.raman@example.com called from +91 98400 33344",
      nested: { razorpaySignature: "deadbeef" },
    }) as Record<string, any>;
    expect(out.orderId).toBe("DB-261201-ABCDE");
    expect(out.password).toBe("[redacted]");
    expect(out.headers.authorization).toBe("[redacted]");
    expect(out.headers.cookie).toBe("[redacted]");
    expect(out.apiKey).toBe("[redacted]");
    expect(out.nested.razorpaySignature).toBe("[redacted]");
    expect(out.note).not.toContain("asha.raman");
    expect(out.note).not.toContain("98400 33344");
    expect(out.note).toContain("a***@example.com");
    expect(out.note).toContain("***344");
    expect(scrubText("order DB-261201-ABCDE total 1499")).toBe("order DB-261201-ABCDE total 1499");
  });

  it("writes one JSON line per event", async () => {
    vi.stubEnv("LOG_LEVEL", "info");
    const { log } = await import("../lib/logger");
    const writes: string[] = [];
    const spy = vi.spyOn(process.stderr, "write").mockImplementation((chunk: string | Uint8Array) => {
      writes.push(String(chunk));
      return true;
    });
    log.error("payment.webhook_failed", new Error("bad sig from ravi@example.com"), { paymentId: "pay_123", secret: "x" });
    spy.mockRestore();
    const line = JSON.parse(writes[0]);
    expect(line).toMatchObject({ level: "error", event: "payment.webhook_failed", paymentId: "pay_123", secret: "[redacted]", errorName: "Error" });
    expect(line.error).toBe("bad sig from r***@example.com");
    expect(typeof line.ts).toBe("string");
  });
});

describe("Schema changes only through migrations", () => {
  it("no request path creates or alters tables", () => {
    const offenders: string[] = [];
    const walk = (dir: string) => {
      for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
        const p = path.join(dir, e.name);
        if (e.isDirectory()) walk(p);
        else if (/\.(ts|tsx)$/.test(e.name) && /\b(CREATE TABLE|ALTER TABLE|DROP TABLE|CREATE INDEX)\b/.test(fs.readFileSync(p, "utf8"))) {
          offenders.push(path.relative(ROOT, p));
        }
      }
    };
    walk(path.join(ROOT, "src/lib"));
    walk(path.join(ROOT, "src/app"));
    expect(offenders).toEqual([]);
  });
});
