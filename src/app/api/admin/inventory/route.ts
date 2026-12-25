import { NextRequest, NextResponse } from "next/server";
import { invalidateCatalog } from "@/lib/catalog-cache";
import { getAdminSession } from "@/lib/session";
import {
  ADJUSTMENT_REASONS,
  AdjustmentReason,
  InventoryError,
  adjustStock,
  getStockOverview,
  listMovements,
  movementHistoryAvailable,
} from "@/lib/inventory-store";
import { log } from "@/lib/logger";

export const dynamic = "force-dynamic";

/**
 * Admin inventory API (permissions enforced in middleware: GET → catalog.manage, POST → inventory.manage).
 *  GET  /api/admin/inventory                    → stock overview of products + combos
 *  GET  /api/admin/inventory?id=..&kind=..      → movement history of one item
 *  GET  /api/admin/inventory?movements=1        → latest movements across all items
 *  POST /api/admin/inventory {kind,id,change|setTo,reason,note?} → adjust stock (actor = signed-in admin)
 */
export async function GET(req: NextRequest) {
  const admin = getAdminSession(req);
  if (!admin) return NextResponse.json({ success: false, error: "Unauthorized." }, { status: 401 });
  try {
    const { searchParams } = new URL(req.url);
    const id = searchParams.get("id");
    const kindParam = searchParams.get("kind");
    const kind = kindParam === "combo" ? "combo" : kindParam === "product" ? "product" : undefined;
    const historyAvailable = movementHistoryAvailable();

    if (id || searchParams.get("movements")) {
      const movements = await listMovements({
        id: id || undefined,
        kind,
        limit: Number(searchParams.get("limit")) || (id ? 200 : 100),
      });
      return NextResponse.json({ success: true, movements, historyAvailable });
    }

    const items = await getStockOverview();
    return NextResponse.json({ success: true, items, historyAvailable });
  } catch (err: any) {
    log.error("api.admin.inventory", err, { message: "GET /api/admin/inventory error" });
    return NextResponse.json({ success: false, error: "Could not load inventory." }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  const admin = getAdminSession(req);
  if (!admin) return NextResponse.json({ success: false, error: "Unauthorized." }, { status: 401 });
  let body: any;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ success: false, error: "Invalid request." }, { status: 400 });
  }

  const reason = String(body?.reason || "") as AdjustmentReason;
  if (!(ADJUSTMENT_REASONS as readonly string[]).includes(reason)) {
    return NextResponse.json({ success: false, error: "Choose a reason for this stock change." }, { status: 400 });
  }
  const toInt = (v: unknown) => (v === undefined || v === null || v === "" ? undefined : Number(v));

  try {
    const result = await adjustStock({
      kind: body?.kind === "combo" ? "combo" : "product",
      id: String(body?.id || ""),
      change: toInt(body?.change),
      setTo: toInt(body?.setTo),
      reason,
      note: typeof body?.note === "string" ? body.note : undefined,
      actor: admin.email || admin.sub,
    });
    invalidateCatalog();
    return NextResponse.json({ success: true, result, historyAvailable: movementHistoryAvailable() });
  } catch (err: any) {
    if (err instanceof InventoryError) {
      const status = err.code === "not_found" ? 404 : err.code === "below_zero" ? 409 : 400;
      return NextResponse.json({ success: false, error: err.message, code: err.code }, { status });
    }
    log.error("api.admin.inventory", err, { message: "POST /api/admin/inventory error" });
    return NextResponse.json({ success: false, error: "Could not update stock." }, { status: 500 });
  }
}
