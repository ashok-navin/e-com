import { NextRequest, NextResponse } from "next/server";
import { updateOwnCredentials, getAdminUserByEmail } from "@/lib/admin-users-store";
import { ADMIN_COOKIE, createToken, cookieOptions, getAdminSession } from "@/lib/session";
import { ROLE_LABEL, ROLE_PERMISSIONS } from "@/lib/permissions";
import { rateLimitAsync } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

// GET /api/admin/auth -> current admin (email, name, role, permissions); 401 when not signed in
export async function GET(req: NextRequest) {
  const session = getAdminSession(req);
  if (!session) {
    return NextResponse.json({ success: false, error: "Not signed in." }, { status: 401 });
  }
  const email = session.email || session.sub;
  const user = await getAdminUserByEmail(email).catch(() => null);
  const role = session.adminRole || "owner";
  return NextResponse.json({
    success: true,
    email,
    name: user?.name || ROLE_LABEL[role],
    role,
    roleLabel: ROLE_LABEL[role],
    permissions: ROLE_PERMISSIONS[role],
  });
}

// POST /api/admin/auth -> change the signed-in admin's own email and/or password.
// Body: { currentPassword, email?, newPassword?, confirmPassword? } — the current password is always required.
export async function POST(req: NextRequest) {
  const session = getAdminSession(req);
  if (!session) {
    return NextResponse.json({ success: false, error: "Not signed in." }, { status: 401 });
  }
  const limited = await rateLimitAsync(req, "admin-credentials", 5, 15 * 60_000);
  if (limited) return limited;

  try {
    const body = await req.json();
    const { email, newPassword, confirmPassword, currentPassword } = body || {};

    if (!currentPassword || typeof currentPassword !== "string") {
      return NextResponse.json({ success: false, error: "Enter your current password to make changes." }, { status: 400 });
    }
    if (newPassword || confirmPassword) {
      if (newPassword !== confirmPassword) {
        return NextResponse.json({ success: false, error: "Passwords do not match." }, { status: 400 });
      }
    }

    const updated = await updateOwnCredentials(session.email || session.sub, currentPassword, {
      email: typeof email === "string" ? email : undefined,
      newPassword: typeof newPassword === "string" && newPassword ? newPassword : undefined,
    });

    const res = NextResponse.json({
      success: true,
      message: newPassword ? "Email and password updated." : "Email updated.",
      email: updated.email,
    });
    res.cookies.set(ADMIN_COOKIE, createToken("admin", updated.email, updated.email, updated.role), cookieOptions("admin"));
    return res;
  } catch (err) {
    const message = err instanceof Error ? err.message : "Could not update your sign-in details.";
    return NextResponse.json({ success: false, error: message }, { status: 400 });
  }
}
