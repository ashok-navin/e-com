/**
 * Security guard: every table in the public schema must have Row Level Security enabled.
 * On Supabase, public tables are reachable through the REST API with the public anon key,
 * so a table created without RLS (as hero_slides once was) would be readable and writable
 * by anyone. This test fails as soon as a new migration adds a table without RLS.
 *
 *   TEST_DATABASE_URL=postgres://user:pass@127.0.0.1:5433/postgres npx vitest run src/__tests__/rls-guard.db.test.ts
 */
import { afterAll, describe, expect, it } from "vitest";
import { Pool } from "pg";

const URL = process.env.TEST_DATABASE_URL;
const d = URL ? describe : describe.skip;

d("RLS guard", () => {
  const pool = new Pool({ connectionString: URL });
  afterAll(() => pool.end());

  it("has RLS enabled on every public table", async () => {
    const { rows } = await pool.query<{ relname: string }>(
      `SELECT c.relname FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
        WHERE n.nspname = 'public' AND c.relkind = 'r' AND NOT c.relrowsecurity ORDER BY 1`,
    );
    expect(rows.map((r) => r.relname)).toEqual([]);
  });

  it("gives the anon and authenticated API roles no access to internal tables", async () => {
    const { rows } = await pool.query<{ grantee: string; table_name: string }>(
      `SELECT grantee, table_name FROM information_schema.role_table_grants
        WHERE table_schema = 'public' AND grantee IN ('anon', 'authenticated')
          AND table_name IN ('hero_slides', 'schema_migrations', 'admin_users', 'audit_logs')`,
    );
    expect(rows).toEqual([]);
  });
});
