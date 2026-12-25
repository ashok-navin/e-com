/**
 * scripts/create-owner.mjs against PostgreSQL: the account it writes must sign in through the app's
 * real admin login, and re-running it resets the password.
 *
 *   TEST_DATABASE_URL=postgres://user:pass@127.0.0.1:5433/postgres npx vitest run src/__tests__/create-owner.db.test.ts
 */
import pg from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const URL = process.env.TEST_DATABASE_URL;
const d = URL ? describe : describe.skip;

d("create-owner script", () => {
  let client: pg.Client;
  const email = "script-owner@example.test";

  beforeAll(async () => {
    process.env.DATABASE_URL = URL;
    client = new pg.Client({ connectionString: URL });
    await client.connect();
    await client.query("DELETE FROM admin_users WHERE email = $1", [email]);
  });
  afterAll(async () => {
    await client.query("DELETE FROM admin_users WHERE email = $1", [email]);
    await client.end();
  });

  it("validates input like the admin screens do", async () => {
    const { validate } = await import("../../scripts/create-owner.mjs");
    expect(validate("not-an-email", "longenough1", "longenough1").error).toMatch(/e-mail/);
    expect(validate(email, "short", "short").error).toMatch(/at least 10/);
    expect(validate(email, "longenough1", "different11").error).toMatch(/do not match/);
    expect(validate(" Script-Owner@Example.test ", "longenough1", "longenough1")).toEqual({ email });
  });

  it("creates an Owner that the app's login accepts, and resets the password on re-run", async () => {
    const { upsertOwner } = await import("../../scripts/create-owner.mjs");
    const { verifyAdminLogin } = await import("../lib/admin-users-store");

    await upsertOwner(client, email, "first-pass-123");
    const row = (await client.query("SELECT role, status, password FROM admin_users WHERE email = $1", [email])).rows[0];
    expect(row).toMatchObject({ role: "owner", status: "Active" });
    expect(row.password.startsWith("scrypt$")).toBe(true);
    expect(row.password).not.toContain("first-pass-123");
    expect((await verifyAdminLogin(email, "first-pass-123"))?.role).toBe("owner");

    await client.query("UPDATE admin_users SET status = 'Disabled', role = 'order_staff' WHERE email = $1", [email]);
    await upsertOwner(client, email, "second-pass-456");
    expect(await verifyAdminLogin(email, "first-pass-123")).toBeNull();
    expect((await verifyAdminLogin(email, "second-pass-456"))?.role).toBe("owner");
  });
});
