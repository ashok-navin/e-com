import { NextRequest, NextResponse } from "next/server";
import { rateLimitAsync } from "@/lib/rate-limit";
import { getCollection } from "@/lib/db";
import { jsonWritesAllowed, rethrowIfDatabaseRequired } from "@/lib/data-mode";
import fs from "fs";
import path from "path";
import { log } from "@/lib/logger";

export const dynamic = "force-dynamic";

const DATA_FILE = path.join(process.cwd(), "src", "data", "checkout-feedback.json");
const MAX_ENTRIES = 1000;

// POST /api/checkout-feedback -> store why a shopper left checkout (no personal data)
export async function POST(req: NextRequest) {
  try {
    const limited = await rateLimitAsync(req, "checkout-feedback", 10, 60 * 60_000);
    if (limited) return limited;

    const body = await req.json();

    const reasons = Array.isArray(body.reasons)
      ? body.reasons.filter((r: unknown) => typeof r === "string").map((r: string) => r.slice(0, 120)).slice(0, 10)
      : [];
    const other = typeof body.other === "string" ? body.other.slice(0, 300) : "";

    if (reasons.length === 0 && !other) {
      return NextResponse.json({ success: true, skipped: true });
    }

    const id = `fb-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const cartTotal = Number(body.cartTotal) || 0;
    const itemCount = Math.max(0, Math.floor(Number(body.itemCount) || 0));

    const col = await getCollection("checkout_feedback");
    if (col) {
      try {
        await col.insertOne({
          id,
          reasons,
          other,
          cartTotal,
          itemCount,
          createdAt: new Date().toISOString(),
        });
        return NextResponse.json({ success: true });
      } catch (err) {
        rethrowIfDatabaseRequired(err);
      }
    }

    if (!jsonWritesAllowed()) {
      throw new Error("Database is required to save checkout feedback.");
    }

    let entries: any[] = [];
    try {
      entries = JSON.parse(fs.readFileSync(DATA_FILE, "utf-8"));
      if (!Array.isArray(entries)) entries = [];
    } catch {
      entries = [];
    }

    entries.unshift({
      id,
      reasons,
      other,
      cartTotal,
      itemCount,
      createdAt: new Date().toISOString(),
    });

    fs.writeFileSync(DATA_FILE, JSON.stringify(entries.slice(0, MAX_ENTRIES), null, 2), "utf-8");
    return NextResponse.json({ success: true });
  } catch (error: any) {
    log.error("api.checkout-feedback", error, { message: "POST /api/checkout-feedback error" });
    return NextResponse.json({ success: false, error: "Could not save feedback." }, { status: 500 });
  }
}
