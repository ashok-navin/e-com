import { NextRequest, NextResponse } from "next/server";
import { getStoreSettingsFromDb, updateStoreSettingsInDb, optionalAmount } from "@/lib/store-settings";
import { getAdminSession } from "@/lib/session";
import { invalidateCatalog } from "@/lib/catalog-cache";
import { log } from "@/lib/logger";

export const dynamic = "force-dynamic";

const PRIVATE_KEYS = ["smtpHost", "smtpPort", "smtpUser", "smtpPass"] as const;

// GET /api/settings -> public store info + shipping tiers. SMTP details are never sent to non-admins,
// and the SMTP password is never sent to anyone (admins only learn whether one is saved).
export async function GET(req: NextRequest) {
  try {
    const settings: Record<string, any> = { ...(await getStoreSettingsFromDb()) };
    const isAdmin = !!getAdminSession(req);

    if (isAdmin) {
      settings.smtpPassSet = !!settings.smtpPass;
      settings.smtpPass = "";
    } else {
      for (const key of PRIVATE_KEYS) delete settings[key];
    }

    return NextResponse.json({ success: true, settings });
  } catch (error: any) {
    log.error("api.settings", error, { message: "GET /api/settings error" });
    return NextResponse.json(
      { success: false, error: "Failed to fetch store settings" },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const candidate: Record<string, any> = {
      storeName: body.storeName,
      storeEmail: body.storeEmail,
      storePhone: body.storePhone,
      storeAddress: body.storeAddress,
      shopTimings: body.shopTimings,
      smtpHost: body.smtpHost,
      smtpPort: body.smtpPort ? Number(body.smtpPort) : undefined,
      smtpUser: body.smtpUser,
      // blank = keep the saved password
      smtpPass: typeof body.smtpPass === "string" && body.smtpPass.trim() ? body.smtpPass : undefined,
      senderName: body.senderName,
      hideEmptyCategories: typeof body.hideEmptyCategories === "boolean" ? body.hideEmptyCategories : undefined,
      // empty = not set (null clears a saved amount); never replaced by a guessed default
      tier1MaxAmount: body.tier1MaxAmount === undefined ? undefined : optionalAmount(body.tier1MaxAmount) ?? null,
      // empty = not set (null clears a saved amount); never replaced by a guessed default
      tier1DeliveryFee: body.tier1DeliveryFee === undefined ? undefined : optionalAmount(body.tier1DeliveryFee) ?? null,
      // empty = not set (null clears a saved amount); never replaced by a guessed default
      tier2MaxAmount: body.tier2MaxAmount === undefined ? undefined : optionalAmount(body.tier2MaxAmount) ?? null,
      // empty = not set (null clears a saved amount); never replaced by a guessed default
      tier2DeliveryFee: body.tier2DeliveryFee === undefined ? undefined : optionalAmount(body.tier2DeliveryFee) ?? null,
      // empty = not set (null clears a saved amount); never replaced by a guessed default
      freeShippingMinAmount: body.freeShippingMinAmount === undefined ? undefined : optionalAmount(body.freeShippingMinAmount) ?? null,
    };
    const updates = Object.fromEntries(Object.entries(candidate).filter(([, v]) => v !== undefined));
    const saved: Record<string, any> = { ...(await updateStoreSettingsInDb(updates)) };
    invalidateCatalog();
    saved.smtpPassSet = !!saved.smtpPass;
    saved.smtpPass = "";
    const settings = saved;
    return NextResponse.json({ success: true, settings });
  } catch (error: any) {
    log.error("api.settings", error, { message: "POST /api/settings error" });
    return NextResponse.json(
      { success: false, error: "Failed to update store settings" },
      { status: 500 }
    );
  }
}
