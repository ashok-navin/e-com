/**
 * Central Supabase configuration helpers.
 * Never exposes SUPABASE_SERVICE_ROLE_KEY to browser bundles.
 */

const PLACEHOLDER_RE = /your[-_]|placeholder|example\.supabase/i;

function cleanEnv(value: string | undefined): string {
  const v = (value || "").trim();
  if (!v || PLACEHOLDER_RE.test(v)) return "";
  return v;
}

export function getSupabaseUrl(): string {
  return cleanEnv(process.env.NEXT_PUBLIC_SUPABASE_URL);
}

export function getSupabasePublishableKey(): string {
  return (
    cleanEnv(process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY) ||
    cleanEnv(process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY)
  );
}

export function getSupabaseServiceRoleKey(): string {
  if (typeof window !== "undefined") {
    throw new Error("SUPABASE_SERVICE_ROLE_KEY must never be accessed in browser code.");
  }
  return cleanEnv(process.env.SUPABASE_SERVICE_ROLE_KEY);
}

export function isSupabaseConfigured(): boolean {
  const url = getSupabaseUrl();
  const key = getSupabasePublishableKey();
  return Boolean(url.startsWith("https://") && key.length > 10);
}

export function isSupabaseAdminConfigured(): boolean {
  if (typeof window !== "undefined") return false;
  const url = getSupabaseUrl();
  const serviceKey = getSupabaseServiceRoleKey();
  return Boolean(url.startsWith("https://") && serviceKey.length > 10);
}
