import { NextRequest, NextResponse } from "next/server";
import { getAuditLog } from "@/lib/audit-log";

export const dynamic = "force-dynamic";
// Access: middleware requires the "audit.view" permission.

// GET /api/admin/audit?limit=200 -> most recent admin actions (database mode only)
export async function GET(req: NextRequest) {
  const limit = Number(new URL(req.url).searchParams.get("limit") || 200);
  try {
    return NextResponse.json({ success: true, entries: await getAuditLog(limit) });
  } catch (err) {
    return NextResponse.json({ success: false, error: err instanceof Error ? err.message : "Could not load the audit log." }, { status: 500 });
  }
}
