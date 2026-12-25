#!/usr/bin/env node
/**
 * Minimal SQL migration runner for Dr Beppy's.
 *
 *   npm run db:migrate            apply pending migrations in db/migrations (in deterministic filename order)
 *   npm run db:status             list applied / pending migrations without changing anything (strictly read-only)
 *
 * Connection: DATABASE_URL, or DB_HOST / DB_PORT / DB_NAME / DB_USER / DB_PASSWORD / DB_SSL / DB_SSL_CA_FILE
 * (same variables and strict TLS rules as src/lib/db.ts). Each migration runs in its own transaction and is
 * recorded in schema_migrations by its unique full filename + SHA-256 checksum.
 */
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import pg from "pg";
import { getPgClientConfig, loadLocalEnv } from "./pg-config.mjs";

loadLocalEnv();

const DIR = path.join(process.cwd(), "db", "migrations");
const statusOnly = process.argv.includes("--status");

// Deterministic ASCII sort by full filename (handles shared numeric prefixes such as 005_catalog.sql and 005_order_note_visibility.sql)
const files = fs
  .readdirSync(DIR)
  .filter((f) => /^\d{3}_.+\.sql$/.test(f))
  .sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));

const client = new pg.Client(getPgClientConfig());
await client.connect();
try {
  let applied = new Map();
  if (statusOnly) {
    const reg = await client.query("SELECT to_regclass('public.schema_migrations') AS tbl");
    if (reg.rows[0]?.tbl) {
      applied = new Map(
        (await client.query("SELECT name, checksum FROM schema_migrations")).rows.map((r) => [r.name, r.checksum])
      );
    }
  } else {
    await client.query(`
      CREATE TABLE IF NOT EXISTS schema_migrations (
        name VARCHAR(255) PRIMARY KEY,
        checksum VARCHAR(64) NOT NULL,
        applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )`);
    applied = new Map(
      (await client.query("SELECT name, checksum FROM schema_migrations")).rows.map((r) => [r.name, r.checksum])
    );
  }

  let ran = 0;
  for (const file of files) {
    const sql = fs.readFileSync(path.join(DIR, file), "utf8");
    const checksum = crypto.createHash("sha256").update(sql).digest("hex");
    if (applied.has(file)) {
      if (applied.get(file) !== checksum) {
        throw new Error(`${file} was changed after it was applied. Add a new migration instead of editing it.`);
      }
      if (statusOnly) console.log(`applied  ${file}`);
      continue;
    }
    if (statusOnly) {
      console.log(`pending  ${file}`);
      continue;
    }
    process.stdout.write(`applying ${file} ... `);
    await client.query("BEGIN");
    try {
      await client.query(sql);
      await client.query("INSERT INTO schema_migrations (name, checksum) VALUES ($1, $2)", [file, checksum]);
      await client.query("COMMIT");
      console.log("done");
      ran++;
    } catch (err) {
      await client.query("ROLLBACK");
      console.log("FAILED");
      throw err;
    }
  }
  if (!statusOnly) console.log(ran ? `${ran} migration(s) applied.` : "Database is up to date.");
} catch (err) {
  console.error(err instanceof Error ? err.message : err);
  process.exitCode = 1;
} finally {
  await client.end();
}
