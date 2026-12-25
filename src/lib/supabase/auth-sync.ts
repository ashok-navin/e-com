import type { Customer } from "@/types";

export async function syncCustomerProfileRow(_customer: Customer, _authUserId?: string | null): Promise<void> {
  // MongoDB is the active database; Supabase profile sync is disabled.
}

export async function syncCustomerToSupabaseAuth(_params: {
  customer: Customer;
  password?: string;
  plainPassword?: string;
  signInSession?: boolean;
}): Promise<string | null> {
  return null;
}

export async function updateSupabasePasswordForCustomer(_customerId: string, _newPassword: string): Promise<void> {
  // No-op in MongoDB mode.
}

export async function signOutSupabaseSession(): Promise<void> {
  // No-op in MongoDB mode.
}

export async function getSupabaseSessionCustomerEmail(): Promise<{ authUserId: string; email: string } | null> {
  return null;
}

export async function syncAdminRoleRecord(_email: string, _role: string): Promise<void> {
  // No-op in MongoDB mode.
}
