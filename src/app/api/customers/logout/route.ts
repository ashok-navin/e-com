import { NextResponse } from "next/server";
import { CUSTOMER_COOKIE } from "@/lib/session";
import { signOutSupabaseSession } from "@/lib/supabase/auth-sync";

export const dynamic = "force-dynamic";

export async function POST() {
  await signOutSupabaseSession();
  const res = NextResponse.json({ success: true });
  res.cookies.set(CUSTOMER_COOKIE, "", { httpOnly: true, path: "/", maxAge: 0 });
  return res;
}
