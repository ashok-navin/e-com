import { NextRequest, NextResponse } from "next/server";
import { getAdminSession } from "@/lib/session";
import { hasPermission } from "@/lib/permissions";
import { getDashboardStats } from "@/lib/dashboard-stats";
import { log } from "@/lib/logger";

export const dynamic = "force-dynamic";

/**
 * GET /api/admin/dashboard → today / last-7-days orders, orders to confirm, cash still to collect on COD
 * orders and low-stock products. Read-only. The route needs dashboard.view (middleware); order figures also
 * need orders.view and the stock list needs inventory.manage, otherwise that section comes back "forbidden".
 */
export async function GET(req: NextRequest) {
  const admin = getAdminSession(req);
  if (!admin || !hasPermission(admin.adminRole, "dashboard.view")) {
    return NextResponse.json({ success: false, error: "Unauthorized." }, { status: 401 });
  }
  try {
    const stats = await getDashboardStats({
      orders: hasPermission(admin.adminRole, "orders.view"),
      inventory: hasPermission(admin.adminRole, "inventory.manage"),
    });
    return NextResponse.json({ success: true, ...stats }, { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    log.error("api.admin.dashboard", err, { message: "GET /api/admin/dashboard error" });
    return NextResponse.json({ success: false, error: "Could not load the dashboard." }, { status: 500 });
  }
}
