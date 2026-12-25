/**
 * GET /api/customers?lookup= tells checkout whether it must ask the shopper to log in.
 * Only a real account counts: a record made automatically for a guest order (no password, or only
 * present in order history) must not, or a returning guest would be asked for a password they never set.
 *
 *   TEST_DATABASE_URL=postgres://user:pass@127.0.0.1:5433/postgres npx vitest run src/__tests__/customer-lookup.db.test.ts
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { NextRequest } from "next/server";

const URL = process.env.TEST_DATABASE_URL;
const d = URL ? describe : describe.skip;

d("customer lookup", () => {
  let pool: NonNullable<ReturnType<typeof import("../lib/db").getDbPool>>;
  let GET: typeof import("../app/api/customers/route").GET;
  const ids = ["cust-lookup-acct", "cust-lookup-guest", "ord-cust-lookup-hist", "cust-g-lookup-google"];

  const lookup = async (value: string) => {
    const res = await GET(new NextRequest(`http://localhost/api/customers?lookup=${encodeURIComponent(value)}`));
    return (await res.json()) as { success: boolean; exists: boolean };
  };

  beforeAll(async () => {
    process.env.DATABASE_URL = URL;
    pool = (await import("../lib/db")).getDbPool()!;
    GET = (await import("../app/api/customers/route")).GET;
    await pool.query("DELETE FROM customers WHERE id = ANY($1)", [ids]);
    const { hashPassword } = await import("../lib/password");
    const insert = (id: string, email: string, password: string) =>
      pool.query("INSERT INTO customers (id, name, email, password, status, joined_date) VALUES ($1, 'T', $2, $3, 'New', 'today')", [id, email, password]);
    await insert(ids[0], "lookup-account@example.test", hashPassword("secret-pass-1"));
    await insert(ids[1], "lookup-guest@example.test", "");
    await insert(ids[2], "lookup-history@example.test", "");
    await insert(ids[3], "lookup-google@example.test", "");
  });

  afterAll(async () => {
    await pool.query("DELETE FROM customers WHERE id = ANY($1)", [ids]);
  });

  it("reports a real account", async () => {
    expect((await lookup("lookup-account@example.test")).exists).toBe(true);
  });

  it("does not treat a guest-order record as an account", async () => {
    expect((await lookup("lookup-guest@example.test")).exists).toBe(false);
  });

  it("does not treat an order-history-only record as an account", async () => {
    expect((await lookup("lookup-history@example.test")).exists).toBe(false);
  });

  it("still reports a Google sign-in account", async () => {
    expect((await lookup("lookup-google@example.test")).exists).toBe(true);
  });

  it("reports nothing for an unknown email", async () => {
    expect((await lookup("nobody-here@example.test")).exists).toBe(false);
  });
});
