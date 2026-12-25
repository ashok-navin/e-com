import { NextRequest, NextResponse } from "next/server";
import { invalidateCatalog } from "@/lib/catalog-cache";
import { getSpotlightProductFromDb, saveSpotlightProductToDb } from "@/lib/spotlight-store";
import { getProductByIdFromDb, isProductPubliclyVisible } from "@/lib/products-store";
import { log } from "@/lib/logger";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const data = await getSpotlightProductFromDb();
    return NextResponse.json({ success: true, data });
  } catch (error: any) {
    log.error("api.spotlight", error, { message: "GET /api/spotlight error" });
    return NextResponse.json({ success: false, error: "Could not load the spotlight." }, { status: 500 });
  }
}

// POST (admin, catalog.manage via middleware): save spotlight settings.
// Prices are not accepted from the form; they come from the linked product.
export async function POST(req: NextRequest) {
  try {
    const body = await req.json();

    if (body.productId) {
      const product = await getProductByIdFromDb(String(body.productId));
      if (!product) {
        return NextResponse.json({ success: false, error: "The selected product no longer exists." }, { status: 400 });
      }
      if (!isProductPubliclyVisible(product)) {
        return NextResponse.json(
          { success: false, error: "The selected product is not published. Publish it first or choose another product." },
          { status: 400 }
        );
      }
    }

    const updated = await saveSpotlightProductToDb(body);
    invalidateCatalog();
    return NextResponse.json({ success: true, data: updated });
  } catch (error: any) {
    log.error("api.spotlight", error, { message: "POST /api/spotlight error" });
    return NextResponse.json({ success: false, error: "Could not save the spotlight." }, { status: 500 });
  }
}
