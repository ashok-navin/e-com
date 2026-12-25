import { NextRequest, NextResponse } from "next/server";
import { invalidateCatalog } from "@/lib/catalog-cache";
import { getSiteImagesFromDb, updateSiteImagesInDb, DEFAULT_SITE_IMAGES } from "@/lib/site-images-store";
import { log } from "@/lib/logger";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const images = await getSiteImagesFromDb();
    return NextResponse.json({
      success: true,
      images,
      defaults: DEFAULT_SITE_IMAGES,
    });
  } catch (error: any) {
    log.error("api.site-images", error, { message: "GET /api/site-images error" });
    return NextResponse.json(
      { success: false, error: "Failed to fetch site images", defaults: DEFAULT_SITE_IMAGES },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const updates = body.images || body;

    if (!updates || typeof updates !== "object") {
      return NextResponse.json(
        { success: false, error: "Invalid updates format. Expected { images: { ... } }" },
        { status: 400 }
      );
    }

    const updated = await updateSiteImagesInDb(updates);
    invalidateCatalog();
    return NextResponse.json({
      success: true,
      images: updated,
      message: "Images updated successfully",
    });
  } catch (error: any) {
    log.error("api.site-images", error, { message: "POST /api/site-images error" });
    return NextResponse.json(
      { success: false, error: error.message || "Failed to update images" },
      { status: 500 }
    );
  }
}
