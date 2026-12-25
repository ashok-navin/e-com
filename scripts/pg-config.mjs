import fs from "node:fs";
import path from "node:path";

const PLACEHOLDER_RE = /your[-_]|placeholder|example\.supabase/i;

export function loadLocalEnv(root = process.cwd()) {
  for (const name of [".env.local", ".env"]) {
    const file = path.join(root, name);
    if (!fs.existsSync(file)) continue;
    for (const rawLine of fs.readFileSync(file, "utf8").split(/\r?\n/)) {
      const line = rawLine.trim();
      if (!line || line.startsWith("#")) continue;
      const eq = line.indexOf("=");
      if (eq <= 0) continue;
      const key = line.slice(0, eq).trim();
      let val = line.slice(eq + 1).trim();
      if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
        val = val.slice(1, -1);
      }
      if (!val || PLACEHOLDER_RE.test(val)) continue;
      if (!process.env[key]) process.env[key] = val;
    }
  }
}

export function resolvePgSslConfig(root = process.cwd()) {
  const inlineCa = process.env.DB_SSL_CA?.trim();
  const caFile = process.env.DB_SSL_CA_FILE?.trim();

  if (inlineCa || caFile) {
    if (inlineCa) {
      return { ca: inlineCa.replace(/\\n/g, "\n"), rejectUnauthorized: true };
    }
    const resolvedPath = path.isAbsolute(caFile) ? caFile : path.resolve(root, caFile);
    if (!fs.existsSync(resolvedPath)) {
      throw new Error(`DB_SSL_CA_FILE does not exist: ${resolvedPath}`);
    }
    return { ca: fs.readFileSync(resolvedPath, "utf8"), rejectUnauthorized: true };
  }

  const mode = (process.env.DB_SSL || "").trim().toLowerCase();
  if (mode === "verify" || mode === "verify-full") {
    return { rejectUnauthorized: true };
  }
  if (mode === "true" || mode === "require") {
    throw new Error(
      `Insecure DB_SSL=${mode} without a CA certificate is disallowed. Set DB_SSL_CA_FILE (e.g. certs/prod-ca-2021.crt) with DB_SSL=verify.`
    );
  }
  return undefined;
}

export function getPgClientConfig(root = process.cwd()) {
  const ssl = resolvePgSslConfig(root);
  if (process.env.DATABASE_URL) {
    return { connectionString: process.env.DATABASE_URL.trim(), ssl };
  }
  if (!process.env.DB_PASSWORD) {
    throw new Error("No database configured: set DATABASE_URL or DB_HOST/DB_NAME/DB_USER/DB_PASSWORD.");
  }
  return {
    host: process.env.DB_HOST || "127.0.0.1",
    port: Number(process.env.DB_PORT || 5432),
    database: process.env.DB_NAME || "postgres",
    user: process.env.DB_USER || "postgres",
    password: process.env.DB_PASSWORD,
    ssl,
  };
}
