/**
 * Structured server logging: one JSON object per line (stdout for info/warn, stderr for error), so
 * any log collector (Vercel, cPanel logs, Datadog, Loki …) can filter by `event` and `level`.
 *
 * Secrets are never logged: values under keys that look like credentials are replaced, and
 * e-mail addresses / phone numbers are masked wherever they appear.
 *
 *   log.info("order.created", { orderId, total });
 *   log.error("payment.webhook_failed", err, { paymentId });
 */

type Level = "debug" | "info" | "warn" | "error";
type Fields = Record<string, unknown>;

const SECRET_KEY = /pass(word)?|secret|token|api[-_]?key|authorization|cookie|signature|private|credential|session/i;
const EMAIL = /([A-Za-z0-9._%+-])[A-Za-z0-9._%+-]*@([A-Za-z0-9.-]+\.[A-Za-z]{2,})/g;
const PHONE = /(?<![\w-])(\+?\d[\d\s-]{7,}\d)(?![\w-])/g;

function maskPhone(m: string): string {
  const digits = m.replace(/\D/g, "");
  return digits.length >= 8 ? `***${digits.slice(-3)}` : m;
}

/** Masks personal data in free text. */
export function scrubText(text: string): string {
  return text.replace(EMAIL, (_m, first, domain) => `${first}***@${domain}`).replace(PHONE, maskPhone);
}

/** Deep copy with secrets removed and personal data masked (depth-limited, cycle-safe). */
export function redact(value: unknown, depth = 0, seen = new WeakSet<object>()): unknown {
  if (value === null || value === undefined) return value;
  if (typeof value === "string") return scrubText(value.length > 2000 ? value.slice(0, 2000) + "…" : value);
  if (typeof value !== "object") return value;
  if (depth > 5) return "[depth]";
  if (seen.has(value as object)) return "[circular]";
  seen.add(value as object);
  if (Array.isArray(value)) return value.slice(0, 50).map((v) => redact(v, depth + 1, seen));
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
    out[k] = SECRET_KEY.test(k) ? "[redacted]" : redact(v, depth + 1, seen);
  }
  return out;
}

function errorFields(err: unknown): Fields {
  if (err instanceof Error) {
    const e = err as Error & { code?: unknown; digest?: unknown };
    return {
      error: scrubText(e.message),
      errorName: e.name,
      ...(e.code !== undefined ? { errorCode: String(e.code) } : {}),
      ...(e.digest !== undefined ? { digest: String(e.digest) } : {}),
      stack: e.stack ? scrubText(e.stack.split("\n").slice(0, 8).join("\n")) : undefined,
    };
  }
  return err === undefined ? {} : { error: scrubText(String(err)) };
}

const ORDER: Record<Level, number> = { debug: 10, info: 20, warn: 30, error: 40 };

function emit(level: Level, event: string, fields: Fields = {}) {
  const min = (process.env.LOG_LEVEL as Level) || (process.env.NODE_ENV === "test" ? "error" : "info");
  if (ORDER[level] < (ORDER[min] ?? 20)) return;
  const line = JSON.stringify({ ts: new Date().toISOString(), level, event, ...(redact(fields) as Fields) });
  if (level === "error" || level === "warn") process.stderr.write(line + "\n");
  else process.stdout.write(line + "\n");
}

export const log = {
  debug: (event: string, fields?: Fields) => emit("debug", event, fields),
  info: (event: string, fields?: Fields) => emit("info", event, fields),
  warn: (event: string, fields?: Fields) => emit("warn", event, fields),
  error: (event: string, err?: unknown, fields?: Fields) => emit("error", event, { ...fields, ...errorFields(err) }),
};

/** For promise chains that must not fail the request but must not hide the failure either. */
export const logFailure = (event: string, fields?: Fields) => (err: unknown) => log.error(event, err, fields);
