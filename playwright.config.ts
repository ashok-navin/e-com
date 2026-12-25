import crypto from "crypto";
import { defineConfig, devices } from "@playwright/test";

/**
 * End-to-end tests against a production build (`next start`) and a DISPOSABLE PostgreSQL database
 * with migrations applied. Never point E2E_DATABASE_URL at real data: the setup writes test rows.
 *
 *   npm run build
 *   E2E_DATABASE_URL=postgres://user:pass@127.0.0.1:5433/postgres npm run test:e2e
 *
 * Payments run as Cash on Delivery only; Razorpay is not configured here, so nothing is charged.
 */
const DB = process.env.E2E_DATABASE_URL;
if (!DB) throw new Error("Set E2E_DATABASE_URL to a disposable, migrated PostgreSQL database.");
const PORT = Number(process.env.E2E_PORT || 3200);
// One random secret per run so sessions from other runs never work here
process.env.E2E_SESSION_SECRET ||= crypto.randomBytes(32).toString("hex");

export default defineConfig({
  testDir: "./e2e",
  globalSetup: "./e2e/global-setup.ts",
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 60_000,
  expect: { timeout: 15_000 },
  reporter: [["list"], ["html", { open: "never" }]],
  use: {
    baseURL: `http://localhost:${PORT}`,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"], viewport: { width: 1440, height: 900 } } },
    // Journeys create a real test order, so they run once (desktop); mobile covers the storefront checks
    { name: "mobile", use: { ...devices["Pixel 7"] }, testIgnore: /journeys\.spec\.ts/ },
  ],
  webServer: {
    command: `npx next start -p ${PORT}`,
    url: `http://localhost:${PORT}/robots.txt`,
    reuseExistingServer: false,
    timeout: 120_000,
    env: {
      DATABASE_URL: DB,
      SESSION_SECRET: process.env.E2E_SESSION_SECRET,
      NEXT_TELEMETRY_DISABLED: "1",
      NEXT_PUBLIC_SITE_URL: `http://localhost:${PORT}`,
      // Never send real e-mail or messages from tests
      SMTP_HOST: "",
      SMTP_USER: "",
      SMTP_PASS: "",
      RAZORPAY_KEY_ID: "",
      RAZORPAY_KEY_SECRET: "",
      OPENAI_API_KEY: "",
      WHATSAPP_ACCESS_TOKEN: "",
      VAPID_PRIVATE_KEY: "",
    },
  },
});
