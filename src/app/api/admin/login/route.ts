import { NextRequest, NextResponse } from "next/server";
import { verifyAdminLogin } from "@/lib/admin-users-store";
import { recordAdminAction } from "@/lib/audit-log";
import { ROLE_PERMISSIONS } from "@/lib/permissions";
import { ADMIN_COOKIE, createToken, cookieOptions } from "@/lib/session";
import { clientIp, rateLimitAsync, resetRateLimit } from "@/lib/rate-limit";
import { log } from "@/lib/logger";
import { syncAdminRoleRecord } from "@/lib/supabase/auth-sync";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    // 5 attempts per IP per 15 minutes
    const limited = await rateLimitAsync(req, "admin-login", 5, 15 * 60_000);
    if (limited) return limited;

    const body = await req.json();
    const { email, password } = body;

    if (!email || !password || typeof email !== "string" || typeof password !== "string") {
      return NextResponse.json(
        { success: false, error: "Email and password are required." },
        { status: 400 }
      );
    }

    const user = await verifyAdminLogin(email, password);

    if (user) {
      resetRateLimit(req, "admin-login");
      await syncAdminRoleRecord(user.email, user.role);
      recordAdminAction({ actorEmail: user.email, actorRole: user.role, action: "LOGIN", target: "/admin/login", ip: clientIp(req) });

      const res = NextResponse.json({
        success: true,
        user: { email: user.email, name: user.name, role: user.role, permissions: ROLE_PERMISSIONS[user.role] },
      });
      res.cookies.set(ADMIN_COOKIE, createToken("admin", user.email, user.email, user.role), cookieOptions("admin"));
      return res;
    }

    return NextResponse.json(
      { success: false, error: "Invalid email or password. Please try again." },
      { status: 401 }
    );
  } catch (err: any) {
    log.error("api.admin.login", err, { message: "POST /api/admin/login error" });
    return NextResponse.json({ success: false, error: "Login failed. Please try again." }, { status: 500 });
  }
}
