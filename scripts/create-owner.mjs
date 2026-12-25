#!/usr/bin/env node
/**
 * Creates (or resets) the Owner admin account directly in the database. Run it on your own computer:
 *
 *   PowerShell:  $env:DATABASE_URL="postgres://..."; npm run create-owner
 *   bash:        DATABASE_URL="postgres://..." npm run create-owner
 *
 * You type the e-mail and password yourself; the password is hidden while typing, stored only as a
 * scrypt hash (the same format the app uses) and never printed or logged.
 * Running it again for the same e-mail resets that account's password and makes it an active Owner.
 * Because an active Owner then exists, the app never creates a temporary password in the server log.
 *
 * Non-interactive (CI/tests): pipe three lines on stdin: e-mail, password, password again.
 */
import crypto from "node:crypto";
import fs from "node:fs";
import readline from "node:readline";
import { pathToFileURL } from "node:url";
import pg from "pg";

const MIN_PASSWORD = 10; // same rule as Admin > Users

function sslConfig() {
  const caText = process.env.DB_SSL_CA || (process.env.DB_SSL_CA_FILE ? fs.readFileSync(process.env.DB_SSL_CA_FILE, "utf8") : "");
  if (caText) return { ca: caText, rejectUnauthorized: true };
  if (process.env.DB_SSL === "verify") return { rejectUnauthorized: true };
  if (process.env.DB_SSL === "true" || process.env.DB_SSL === "require") return { rejectUnauthorized: false };
  // Hosted Postgres URLs that ask for TLS (e.g. ?sslmode=require) are handled by pg itself
  return undefined;
}

export function hashPassword(plain) {
  const salt = crypto.randomBytes(16);
  return `scrypt$${salt.toString("hex")}$${crypto.scryptSync(plain, salt, 64).toString("hex")}`;
}

export function validate(email, password, confirm) {
  const e = String(email || "").trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e)) return { error: "That is not a valid e-mail address." };
  if (!password || password.length < MIN_PASSWORD) return { error: `The password must be at least ${MIN_PASSWORD} characters.` };
  if (password !== confirm) return { error: "The two passwords do not match." };
  return { email: e };
}

/** Reads one line; with hidden=true nothing is echoed (Windows, macOS and Linux terminals). */
function ask(question, hidden = false) {
  return new Promise((resolve) => {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: true });
    if (hidden) {
      rl._writeToOutput = (s) => {
        if (s.includes(question)) rl.output.write(question);
      };
    }
    rl.question(question, (answer) => {
      rl.close();
      if (hidden) process.stdout.write("\n");
      resolve(answer);
    });
  });
}

async function readPiped() {
  const chunks = [];
  for await (const c of process.stdin) chunks.push(c);
  return Buffer.concat(chunks).toString("utf8").split(/\r?\n/);
}

export async function upsertOwner(client, email, password, name = "Owner") {
  const table = await client.query("SELECT to_regclass('public.admin_users') AS t");
  if (!table.rows[0]?.t) throw new Error("The admin_users table does not exist. Run `npm run db:migrate` first.");
  await client.query(
    `INSERT INTO admin_users (name, email, password, role, status) VALUES ($1, $2, $3, 'owner', 'Active')
     ON CONFLICT (email) DO UPDATE SET password = EXCLUDED.password, role = 'owner', status = 'Active', updated_at = NOW()`,
    [name, email, hashPassword(password)]
  );
}

async function main() {
  const url = process.env.DATABASE_URL;
  if (!url) {
    console.error("Set DATABASE_URL first, e.g.  $env:DATABASE_URL=\"postgres://...\"; npm run create-owner");
    process.exit(1);
  }

  let email, password, confirm;
  if (process.stdin.isTTY) {
    console.log("Create the Dr Beppy's Owner admin account.\n");
    email = await ask("Owner e-mail: ");
    password = await ask(`Password (min ${MIN_PASSWORD} characters, hidden): `, true);
    confirm = await ask("Password again: ", true);
  } else {
    [email, password, confirm] = await readPiped();
  }

  const checked = validate(email, password, confirm);
  if (checked.error) {
    console.error(checked.error);
    process.exit(1);
  }

  const client = new pg.Client({ connectionString: url, ssl: sslConfig() });
  try {
    await client.connect();
    await upsertOwner(client, checked.email, password);
  } catch (err) {
    console.error("Could not save the account:", err instanceof Error ? err.message : err);
    process.exit(1);
  } finally {
    await client.end().catch(() => {});
  }
  console.log(`Owner account ready: ${checked.email}. Sign in at /admin/login.`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main();
}
