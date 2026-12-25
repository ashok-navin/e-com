import { NextRequest, NextResponse } from "next/server";
import { getAdminSession } from "@/lib/session";
import { hasPermission } from "@/lib/permissions";
import { getToConfirmCount } from "@/lib/dashboard-stats";
import { isDatabaseConfigured } from "@/lib/data-mode";
import { log } from "@/lib/logger";

export const dynamic = "force-dynamic";

/** GET /api/admin/nav-counts → { toConfirm } for the sidebar badge (one cheap COUNT; orders.view). */
export async function GET(req: NextRequest) {
  const admin = getAdminSession(req);
  if (!admin || !hasPermission(admin.adminRole, "orders.view")) {
    return NextResponse.json({ success: false, error: "Unauthorized." }, { status: 401 });
  }
  if (!isDatabaseConfigured()) return NextResponse.json({ success: true, toConfirm: null }, { headers: { "Cache-Control": "no-store" } });
  try {
    return NextResponse.json(
      { success: true, toConfirm: await getToConfirmCount() },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (err) {
    log.error("api.admin.nav_counts", err, { message: "GET /api/admin/nav-counts error" });
    return NextResponse.json({ success: false, error: "Could not load counts." }, { status: 500 });
  }
}
