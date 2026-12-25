import { NextRequest, NextResponse } from "next/server";
import { invalidateCatalog } from "@/lib/catalog-cache";
import {
  getEverydayNeedsFromDb,
  saveEverydayNeedsToDb,
  EverydayNeedsData,
} from "@/lib/everyday-needs-store";
import { getCategoriesFromDb, getHideEmptyCategories, getProductsFromDb } from "@/lib/catalog-cache";
import { filterTilesWithProducts } from "@/lib/category-visibility";
import { log } from "@/lib/logger";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    let data = await getEverydayNeedsFromDb();
    if (new URL(req.url).searchParams.get("storefront") === "true" && (await getHideEmptyCategories())) {
      const [cats, prods] = await Promise.all([getCategoriesFromDb("published"), getProductsFromDb("published")]);
      data = { ...data, items: filterTilesWithProducts(data.items, cats, prods, true) };
    }
    return NextResponse.json({ success: true, data });
  } catch (error: any) {
    log.error("api.everyday-needs", error, { message: "GET /api/everyday-needs error" });
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as EverydayNeedsData;

    if (!body || !Array.isArray(body.items)) {
      return NextResponse.json(
        { success: false, error: "Invalid data format. Items array is required." },
        { status: 400 }
      );
    }

    const saved = await saveEverydayNeedsToDb({
      sectionHeading: body.sectionHeading || "Shop by Your Everyday Needs",
      sectionSubtitle: body.sectionSubtitle || "Find the right essentials for every day.",
      items: body.items,
    });

    if (!saved) {
      return NextResponse.json(
        { success: false, error: "Failed to save everyday needs data." },
        { status: 500 }
      );
    }

    const updatedData = await getEverydayNeedsFromDb();

    invalidateCatalog();
    return NextResponse.json({
      success: true,
      message: "Everyday needs collection updated successfully!",
      data: updatedData,
    });
  } catch (error: any) {
    log.error("api.everyday-needs", error, { message: "POST /api/everyday-needs error" });
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}
