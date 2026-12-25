import { NextRequest, NextResponse } from "next/server";
import { createAdminUser, listAdminUsers, resetAdminPassword, updateAdminUser } from "@/lib/admin-users-store";
import { ADMIN_ROLES, ROLE_LABEL, ROLE_PERMISSIONS, normalizeRole } from "@/lib/permissions";
import { getAdminSession } from "@/lib/session";

export const dynamic = "force-dynamic";
// Access: middleware requires the "users.manage" permission (Owner) for every method.

function fail(err: unknown, status = 400) {
  return NextResponse.json({ success: false, error: err instanceof Error ? err.message : String(err) }, { status });
}

// GET /api/admin/users -> admin users + the role catalogue (labels and permissions)
export async function GET() {
  try {
    const users = await listAdminUsers();
    const roles = ADMIN_ROLES.map((r) => ({ id: r, label: ROLE_LABEL[r], permissions: ROLE_PERMISSIONS[r] }));
    return NextResponse.json({ success: true, users, roles });
  } catch (err) {
    return fail(err, 500);
  }
}

// POST /api/admin/users -> { name, email, role, password } creates a user;
//                          { action: "reset_password", id, password } sets another admin's password
export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    if (body?.action === "reset_password") {
      await resetAdminPassword(String(body.id), String(body.password || ""));
      return NextResponse.json({ success: true, message: "Password updated." });
    }
    const user = await createAdminUser({
      name: String(body?.name || ""),
      email: String(body?.email || ""),
      role: normalizeRole(body?.role),
      password: String(body?.password || ""),
    });
    return NextResponse.json({ success: true, user }, { status: 201 });
  } catch (err) {
    return fail(err);
  }
}

// PUT /api/admin/users -> { id, name?, role?, status? }
export async function PUT(req: NextRequest) {
  try {
    const body = await req.json();
    const session = getAdminSession(req);
    const user = await updateAdminUser(String(body?.id), {
      name: typeof body?.name === "string" ? body.name : undefined,
      role: body?.role ? normalizeRole(body.role) : undefined,
      status: body?.status === "Disabled" ? "Disabled" : body?.status === "Active" ? "Active" : undefined,
    });
    const note =
      session && user.email === (session.email || session.sub)
        ? "Your own role change takes effect the next time you sign in."
        : "Changes take effect at that admin's next sign-in (sessions last up to 12 hours).";
    return NextResponse.json({ success: true, user, note });
  } catch (err) {
    return fail(err);
  }
}
