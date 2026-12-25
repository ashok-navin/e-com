import { NextRequest, NextResponse } from "next/server";
import { invalidateCatalog } from "@/lib/catalog-cache";
import {
  getProductsFromDb,
  getProductByIdFromDb,
  addProductToDb,
  updateProductInDb,
  deleteProductFromDb,
  duplicateProduct,
  setProductArchived,
  isProductPubliclyVisible,
} from "@/lib/products-store";
import { getAdminSession } from "@/lib/session";
import { adjustStock, recordInitialStock, InventoryError } from "@/lib/inventory-store";
import { getCollection } from "@/lib/db";
import { getAllOrders } from "@/lib/orders-store";
import { primaryImageViolation } from "@/lib/ai-image-rules";
import { log } from "@/lib/logger";

export const dynamic = "force-dynamic";

function adminActor(req: NextRequest): string {
  const s = getAdminSession(req);
  return s?.email || s?.sub || "admin";
}

/** Whether any order line references this product (then it can only be archived, not deleted). */
async function productHasOrders(id: string): Promise<boolean> {
  const col = await getCollection("orders");
  if (col) {
    const found = await col.findOne({ "items.id": id }, { projection: { _id: 1 } });
    return Boolean(found);
  }
  return getAllOrders().some((o) => Array.isArray(o.items) && o.items.some((i) => i.id === id));
}

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const isAdmin = !!getAdminSession(req);
    const id = searchParams.get("id");
    if (id) {
      const product = await getProductByIdFromDb(id);
      // Unpublished drafts and archived products are only visible to the admin
      if (!product || (!isAdmin && !isProductPubliclyVisible(product))) {
        return NextResponse.json({ success: false, error: "Product not found" }, { status: 404 });
      }
      return NextResponse.json({ success: true, product });
    }

    // Visitors only ever get published products; admins can filter by any status
    const status = isAdmin ? searchParams.get("status") || undefined : "published";
    const products = await getProductsFromDb(status);
    return NextResponse.json({ success: true, products });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err.message || "Failed to fetch products" },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();

    // Duplicate an existing product as an unpublished draft
    if (body.action === "duplicate") {
      if (!body.id) {
        return NextResponse.json({ success: false, error: "Product ID is required" }, { status: 400 });
      }
      const copy = await duplicateProduct(String(body.id));
      if (!copy) return NextResponse.json({ success: false, error: "Product not found" }, { status: 404 });
      invalidateCatalog();
      return NextResponse.json({ success: true, product: copy }, { status: 201 });
    }

    if (!body.name || !body.name.trim()) {
      return NextResponse.json(
        { success: false, error: "Product name is required" },
        { status: 400 }
      );
    }

    // An AI image may be in the gallery but never the main photo
    const imageRule = primaryImageViolation(body.images, body.image);
    if (imageRule) return NextResponse.json({ success: false, error: imageRule }, { status: 400 });

    const effectivePrice = Number(body.price) || Number(body.variants?.[0]?.price) || 0;
    if (!effectivePrice || effectivePrice <= 0) {
      return NextResponse.json(
        { success: false, error: "Valid selling price is required" },
        { status: 400 }
      );
    }

    if (Boolean(body.isFeatured)) {
      const all = await getProductsFromDb();
      const allFeatured = all.filter((p) => p.isFeatured);
      if (allFeatured.length >= 5) {
        return NextResponse.json(
          { success: false, error: "Maximum 5 featured products allowed. Please un-feature another product first." },
          { status: 400 }
        );
      }
    }

    // New products can't be created archived; archiving is a separate action
    const status = body.status === "Archived" ? "Unpublished" : body.status;
    const saved = await addProductToDb({ ...body, status, price: effectivePrice });

    // Start the inventory history with the opening stock (database mode)
    try {
      await recordInitialStock("product", saved.id, Number(saved.stock) || 0, adminActor(req));
    } catch (err) {
      log.error("api.products", err, { message: "Could not record initial stock movement" });
    }

    invalidateCatalog();
    return NextResponse.json({ success: true, product: saved });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err.message || "Failed to save product" },
      { status: 500 }
    );
  }
}

export async function PUT(req: NextRequest) {
  try {
    const body = await req.json();

    if (!body.id) {
      return NextResponse.json(
        { success: false, error: "Product ID is required for editing" },
        { status: 400 }
      );
    }

    // Archive / restore: { id, archived: boolean }
    if (typeof body.archived === "boolean") {
      const result = await setProductArchived(String(body.id), body.archived);
      if (!result) return NextResponse.json({ success: false, error: "Product not found" }, { status: 404 });
      invalidateCatalog();
      return NextResponse.json({ success: true, product: result });
    }

    const existing = await getProductByIdFromDb(String(body.id));
    if (!existing) {
      return NextResponse.json({ success: false, error: "Product not found" }, { status: 404 });
    }

    if (body.images !== undefined || body.image !== undefined) {
      const imageRule = primaryImageViolation(body.images ?? existing.images, body.image ?? existing.image);
      if (imageRule) return NextResponse.json({ success: false, error: imageRule }, { status: 400 });
    }

    if (body.isFeatured === true && existing.status === "Archived") {
      return NextResponse.json(
        { success: false, error: "Archived products cannot be featured. Restore the product first." },
        { status: 400 }
      );
    }

    if (body.isFeatured === true) {
      const all = await getProductsFromDb();
      const allFeatured = all.filter((p) => p.isFeatured && p.id !== body.id);
      if (allFeatured.length >= 5) {
        return NextResponse.json(
          { success: false, error: "Maximum 5 featured products allowed. Please un-feature another product first." },
          { status: 400 }
        );
      }
    }

    const updates = { ...body };
    // Archive state only changes through { archived }
    if (existing.status === "Archived" || updates.status === "Archived") delete updates.status;

    // A stock change from the edit form goes through the inventory service so it is recorded
    // (who, when, old → new) in the movement history instead of silently overwriting the number.
    if (updates.stock !== undefined && updates.stock !== null && updates.stock !== "") {
      const nextStock = Math.floor(Number(updates.stock));
      if (!Number.isFinite(nextStock) || nextStock < 0) {
        return NextResponse.json({ success: false, error: "Stock must be a whole number of 0 or more." }, { status: 400 });
      }
      const currentStock = Math.max(0, Number(existing.stock) || 0);
      if (nextStock !== currentStock) {
        try {
          await adjustStock({
            kind: "product",
            id: existing.id,
            setTo: nextStock,
            reason: "manual_adjustment",
            note: "Changed on the product edit form",
            actor: adminActor(req),
          });
        } catch (err) {
          if (err instanceof InventoryError) {
            return NextResponse.json({ success: false, error: err.message }, { status: 400 });
          }
          throw err;
        }
      }
      delete updates.stock;
      delete updates.inStock;
    }

    const updated = await updateProductInDb(body.id, updates);
    if (!updated) {
      return NextResponse.json(
        { success: false, error: "Product not found" },
        { status: 404 }
      );
    }

    invalidateCatalog();
    return NextResponse.json({ success: true, product: updated });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err.message || "Failed to update product" },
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
        { success: false, error: "Product ID is required" },
        { status: 400 }
      );
    }

    // Products that appear on any order are kept for order history: archive instead
    if (await productHasOrders(id)) {
      return NextResponse.json(
        {
          success: false,
          code: "has_orders",
          error: "This product appears on existing orders, so it can't be deleted. Archive it instead to hide it from the shop.",
        },
        { status: 409 }
      );
    }

    const deleted = await deleteProductFromDb(id);
    if (!deleted) return NextResponse.json({ success: false, error: "Product not found" }, { status: 404 });
    invalidateCatalog();
    return NextResponse.json({ success: true, deleted });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err.message || "Failed to delete product" },
      { status: 500 }
    );
  }
}
