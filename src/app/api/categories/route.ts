import { NextRequest, NextResponse } from "next/server";
import { invalidateCatalog } from "@/lib/catalog-cache";
import {
  getCategoriesFromDb,
  getCategoryBySlugFromDb,
  getCategoryByIdFromDb,
  addCategoryToDb,
  updateCategoryInDb,
  deleteCategoryFromDb,
} from "@/lib/categories-store";
import { getHideEmptyCategories, getProductsFromDb as getCachedProducts } from "@/lib/catalog-cache";
import { filterCategoriesWithProducts } from "@/lib/category-visibility";
import { log } from "@/lib/logger";

export const dynamic = "force-dynamic";

// GET /api/categories -> return all categories (or single by slug/id) from DB
export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const slug = searchParams.get("slug");
    const id = searchParams.get("id");
    const publishedOnly = searchParams.get("published") === "true";

    if (slug) {
      const cat = await getCategoryBySlugFromDb(slug);
      if (!cat) {
        return NextResponse.json({ success: false, error: "Category not found" }, { status: 404 });
      }
      return NextResponse.json({ success: true, category: cat });
    }

    if (id) {
      const cat = await getCategoryByIdFromDb(id);
      if (!cat) {
        return NextResponse.json({ success: false, error: "Category not found" }, { status: 404 });
      }
      return NextResponse.json({ success: true, category: cat });
    }

    const categories = await getCategoriesFromDb(publishedOnly ? "published" : undefined);
    if (publishedOnly && searchParams.get("storefront") === "true") {
      // Storefront menus/filters: only categories with published products (setting "Hide categories with no products")
      const hide = await getHideEmptyCategories();
      if (hide) {
        const visible = filterCategoriesWithProducts(categories, await getCachedProducts("published"), true);
        return NextResponse.json({ success: true, categories: visible });
      }
    }
    return NextResponse.json({ success: true, categories });
  } catch (error: any) {
    log.error("api.categories", error, { message: "GET /api/categories error" });
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}

// POST /api/categories -> add new category directly to DB
export async function POST(req: NextRequest) {
  try {
    const body = await req.json();

    if (!body.name || !body.name.trim()) {
      return NextResponse.json({ success: false, error: "Category name is required" }, { status: 400 });
    }

    const newCat = await addCategoryToDb(body);
    invalidateCatalog();
    return NextResponse.json({ success: true, category: newCat }, { status: 201 });
  } catch (error: any) {
    log.error("api.categories", error, { message: "POST /api/categories error" });
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}

// PUT /api/categories -> update category directly in DB
export async function PUT(req: NextRequest) {
  try {
    const body = await req.json();

    if (!body.id) {
      return NextResponse.json({ success: false, error: "Category ID is required" }, { status: 400 });
    }

    const updated = await updateCategoryInDb(body.id, body);
    if (!updated) {
      return NextResponse.json({ success: false, error: "Category not found" }, { status: 404 });
    }

    invalidateCatalog();
    return NextResponse.json({ success: true, category: updated });
  } catch (error: any) {
    log.error("api.categories", error, { message: "PUT /api/categories error" });
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}

// DELETE /api/categories?id=... -> delete category from DB
export async function DELETE(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const id = searchParams.get("id");

    if (!id) {
      return NextResponse.json({ success: false, error: "Category ID is required" }, { status: 400 });
    }

    const result = await deleteCategoryFromDb(id);
    if (!result.deleted) {
      return NextResponse.json(
        { success: false, error: result.error || "Category not found" },
        { status: result.error ? 409 : 404 }
      );
    }

    invalidateCatalog();
    return NextResponse.json({ success: true, message: "Category deleted successfully" });
  } catch (error: any) {
    log.error("api.categories", error, { message: "DELETE /api/categories error" });
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}
