import { NextRequest, NextResponse } from "next/server";
import { invalidateCatalog } from "@/lib/catalog-cache";
import {
  getCombosFromDb,
  saveComboToDb,
  deleteComboFromDb,
  ComboItem,
} from "@/lib/combos-store";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const onlyActive = searchParams.get("active") === "true";
    const combos = await getCombosFromDb(onlyActive);
    return NextResponse.json({ success: true, combos });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err.message || "Failed to fetch combos" },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    if (!body.title || !body.price) {
      return NextResponse.json(
        { success: false, error: "Title and price are required" },
        { status: 400 }
      );
    }

    const slug =
      body.slug ||
      body.title
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, "");

    const newCombo: ComboItem = {
      id: body.id || `combo-${Date.now()}`,
      title: body.title,
      slug,
      badge: body.badge || "",
      description: body.description || "",
      includedItems: body.includedItems || "",
      price: Number(body.price),
      mrp: Number(body.mrp || body.price),
      image: body.image || "/images/buddy/prod-bouquet.png",
      images: Array.isArray(body.images) && body.images.length > 0 ? body.images : [body.image || "/images/buddy/prod-bouquet.png"],
      stock: body.stock !== undefined ? Math.max(0, Number(body.stock)) : 50,
      inStock: (body.stock !== undefined ? Number(body.stock) > 0 : true) && body.inStock !== false,
      hsnCode: body.hsnCode || "",
      benefits: Array.isArray(body.benefits) ? body.benefits : [],
      status: body.status === "Unpublished" || body.status === "draft" ? "Unpublished" : "Published",
      featured: body.status !== "Unpublished" && body.status !== "draft",
    };

    const saved = await saveComboToDb(newCombo);
    invalidateCatalog();
    return NextResponse.json({ success: true, combo: saved });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err.message || "Failed to save combo" },
      { status: 500 }
    );
  }
}

export async function PUT(req: NextRequest) {
  try {
    const body = await req.json();
    if (!body.id || !body.title) {
      return NextResponse.json(
        { success: false, error: "Combo ID and title are required" },
        { status: 400 }
      );
    }

    const slug =
      body.slug ||
      body.title
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, "");

    const combo: ComboItem = {
      id: body.id,
      title: body.title,
      slug,
      badge: body.badge || "",
      description: body.description || "",
      includedItems: body.includedItems || "",
      price: Number(body.price),
      mrp: Number(body.mrp || body.price),
      image: body.image || "/images/buddy/prod-bouquet.png",
      images: Array.isArray(body.images) && body.images.length > 0 ? body.images : [body.image || "/images/buddy/prod-bouquet.png"],
      stock: body.stock !== undefined ? Math.max(0, Number(body.stock)) : 50,
      inStock: (body.stock !== undefined ? Number(body.stock) > 0 : true) && body.inStock !== false,
      hsnCode: body.hsnCode || "",
      benefits: Array.isArray(body.benefits) ? body.benefits : [],
      status: body.status === "Unpublished" || body.status === "draft" ? "Unpublished" : "Published",
      featured: body.status !== "Unpublished" && body.status !== "draft",
    };

    const saved = await saveComboToDb(combo);
    invalidateCatalog();
    return NextResponse.json({ success: true, combo: saved });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err.message || "Failed to update combo" },
      { status: 500 }
    );
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const id = searchParams.get("id");
    if (!id) {
      return NextResponse.json(
        { success: false, error: "ID parameter is required" },
        { status: 400 }
      );
    }

    await deleteComboFromDb(id);
    invalidateCatalog();
    return NextResponse.json({ success: true, message: "Combo deleted" });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err.message || "Failed to delete combo" },
      { status: 500 }
    );
  }
}
