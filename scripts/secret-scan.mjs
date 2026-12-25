#!/usr/bin/env node
/**
 * Secret scan: fails (exit 1) if source files contain credentials or if runtime secret files would be
 * shipped. Run before every commit or deploy:  npm run scan:secrets
 *
 * Values that are obviously fixtures (containing "dummy", "test", "example", "placeholder", "xxx")
 * are ignored, so tests can use fake keys.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SKIP_DIRS = new Set(["node_modules", ".next", ".git", "coverage", "playwright-report", "test-results", ".playwright-mcp", "uploads"]);
const TEXT_EXT = new Set([".ts", ".tsx", ".js", ".mjs", ".cjs", ".json", ".md", ".sql", ".yml", ".yaml", ".env", ".ps1", ".sh", ".txt", ".html", ".css"]);

/** Runtime files that hold secrets or personal data: must never be committed or shipped. */
export const RUNTIME_SECRET_FILES = [
  "src/data/session-secret.txt",
  "src/data/admin-credentials.json",
  "src/data/custom-customers.json",
  "src/data/custom-orders.json",
  "src/data/subscribers.json",
  "src/data/custom-messages.json",
  "src/data/pending-checkouts.json",
  "src/data/password-resets.json",
  "src/data/checkout-feedback.json",
  "src/data/notifications-data.json",
  "src/data/email-campaigns.json",
  "src/data/ai-image-jobs.json",
  "src/data/ai-studio-settings.json",
];

export const PATTERNS = [
  { name: "private key block", re: /-----BEGIN (?:RSA |EC |OPENSSH |DSA |ENCRYPTED )?PRIVATE KEY-----/ },
  { name: "OpenAI key", re: /\bsk-(?:proj-)?[A-Za-z0-9_-]{24,}/ },
  { name: "Razorpay live key", re: /\brzp_live_[A-Za-z0-9]{10,}/ },
  { name: "AWS access key", re: /\bAKIA[0-9A-Z]{16}\b/ },
  { name: "Meta / WhatsApp access token", re: /\bEAA[A-Za-z0-9]{60,}/ },
  { name: "Google OAuth client secret", re: /\bGOCSPX-[A-Za-z0-9_-]{20,}/ },
  { name: "Slack token", re: /\bxox[abprs]-[A-Za-z0-9-]{10,}/ },
  { name: "GitHub token", re: /\bgh[pousr]_[A-Za-z0-9]{30,}/ },
  { name: "database URL with password (non-local host)", re: /postgres(?:ql)?:\/\/[^:\s/]+:[^@\s]{6,}@(?!127\.0\.0\.1|localhost|\[::1\]|host\b)[^\s"'`]+/ },
  { name: "secret assignment", re: /\b(?:SESSION_SECRET|CRON_SECRET|RAZORPAY_KEY_SECRET|RAZORPAY_WEBHOOK_SECRET|SMTP_PASS|DB_PASSWORD|VAPID_PRIVATE_KEY|WHATSAPP_ACCESS_TOKEN|WHATSAPP_APP_SECRET|OPENAI_API_KEY)\s*=\s*["']?[A-Za-z0-9+/_=.-]{12,}/ },
];

const FIXTURE = /dummy|test|example|placeholder|xxx|your[_-]|changeme|<[^>]+>/i;

export function scanText(text, file) {
  const hits = [];
  const lines = text.split(/\r?\n/);
  lines.forEach((line, i) => {
    for (const p of PATTERNS) {
      const m = line.match(p.re);
      if (m && !FIXTURE.test(m[0])) hits.push({ file, line: i + 1, kind: p.name, preview: m[0].slice(0, 12) + "…" });
    }
  });
  return hits;
}

function walk(dir, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.isDirectory()) {
      if (!SKIP_DIRS.has(entry.name)) walk(path.join(dir, entry.name), out);
    } else if (TEXT_EXT.has(path.extname(entry.name)) || entry.name.startsWith(".env")) {
      out.push(path.join(dir, entry.name));
    }
  }
  return out;
}

/** Minimal .gitignore check for root-level env files: exact name or the `.env*` pattern. */
function isGitIgnored(root, rel) {
  const file = path.join(root, ".gitignore");
  if (!fs.existsSync(file)) return false;
  const lines = fs.readFileSync(file, "utf8").split(/\r?\n/).map((l) => l.trim());
  if (lines.includes("!" + rel)) return false;
  return lines.includes(rel) || lines.includes("/" + rel) || (rel.startsWith(".env") && lines.includes(".env*"));
}

export function runScan(root = ROOT) {
  const findings = [];
  const runtime = new Set(RUNTIME_SECRET_FILES.map((f) => path.join(root, f)));
  for (const file of walk(root)) {
    const rel = path.relative(root, file).replace(/\\/g, "/");
    if (runtime.has(file)) continue; // checked below via .gitignore / deploy script instead
    if (rel.startsWith(".env") && rel !== ".env.example") {
      if (isGitIgnored(root, rel)) continue; // local-only file (e.g. created by `vercel link`), never committed or shipped
      findings.push({ file: rel, line: 0, kind: "environment file in the project folder (keep it out of git and the deploy zip)", preview: "" });
      continue;
    }
    const size = fs.statSync(file).size;
    if (size > 2_000_000) continue;
    findings.push(...scanText(fs.readFileSync(file, "utf8"), rel));
  }

  // Runtime secret files must be git-ignored and excluded from the deploy package
  const gitignore = fs.existsSync(path.join(root, ".gitignore")) ? fs.readFileSync(path.join(root, ".gitignore"), "utf8") : "";
  const deploy = fs.existsSync(path.join(root, "scripts/package-deploy.ps1")) ? fs.readFileSync(path.join(root, "scripts/package-deploy.ps1"), "utf8") : "";
  for (const f of RUNTIME_SECRET_FILES) {
    if (!gitignore.split(/\r?\n/).some((l) => l.trim() === f || l.trim() === "/" + f)) {
      findings.push({ file: ".gitignore", line: 0, kind: `does not ignore ${f}`, preview: "" });
    }
    if (!deploy.includes(`"${path.basename(f)}"`)) {
      findings.push({ file: "scripts/package-deploy.ps1", line: 0, kind: `does not exclude ${path.basename(f)}`, preview: "" });
    }
  }
  return findings;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const findings = runScan();
  if (findings.length) {
    console.error(`Secret scan found ${findings.length} problem(s):`);
    for (const f of findings) console.error(`  ${f.file}${f.line ? ":" + f.line : ""}  ${f.kind}${f.preview ? "  (" + f.preview + ")" : ""}`);
    process.exit(1);
  }
  console.log("Secret scan: no credentials found; runtime secret files are git-ignored and excluded from the deploy zip.");
}
