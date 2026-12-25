import { NextRequest, NextResponse } from "next/server";
import { getNavItemsFromDb, saveNavItemsToDb } from "@/lib/navigation-store";
import { getAdminSession } from "@/lib/session";

export const dynamic = "force-dynamic";

export async function GET() {
  const items = await getNavItemsFromDb();
  return NextResponse.json({ success: true, items });
}

export async function PUT(req: NextRequest) {
  if (!getAdminSession(req)) {
    return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
  }
  const body = await req.json();
  if (!Array.isArray(body.items)) {
    return NextResponse.json({ success: false, error: "Items array required" }, { status: 400 });
  }
  const items = await saveNavItemsToDb(body.items);
  return NextResponse.json({ success: true, items });
}

