import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { getSupabaseServiceRoleKey, getSupabaseUrl, isSupabaseAdminConfigured } from "./config";

let adminClient: SupabaseClient | null = null;

/**
 * Trusted server-only Supabase client authenticated with SUPABASE_SERVICE_ROLE_KEY.
 * Bypasses RLS for server-verified commerce, storage uploads, and admin workflows.
 * Never import or call this from client components.
 */
export function getSupabaseAdminClient(): SupabaseClient | null {
  if (typeof window !== "undefined") {
    throw new Error("getSupabaseAdminClient cannot be called in the browser.");
  }
  if (!isSupabaseAdminConfigured()) return null;
  if (!adminClient) {
    adminClient = createClient(getSupabaseUrl(), getSupabaseServiceRoleKey(), {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: false,
      },
    });
  }
  return adminClient;
}
