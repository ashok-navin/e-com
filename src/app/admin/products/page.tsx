"use client";
import React, { useState, useEffect } from "react";
import { AdminShell } from "@/components/admin/AdminShell";
import { flattenCategoryTree } from "@/lib/category-tree";
import Link from "next/link";
import {
  Plus, Search, Trash2, Eye, Edit2, Loader2, RefreshCw, X,
  ExternalLink, CheckCircle, Globe, EyeOff, Lock, Star,
  ShoppingBag, Check, ChevronLeft, ChevronRight,
  Copy, Archive, ArchiveRestore, Boxes, Upload
} from "lucide-react";
import { Product, ProductVariant } from "@/types";
import { ConfirmDialog } from "./_components/ConfirmDialog";
import { AdminToast, useAdminToast } from "./_components/AdminToast";

const STATUS_COLORS: Record<string, string> = {
  Published: "bg-brand-primaryLight text-brand-primaryDark border border-brand-cream200",
  Unpublished: "bg-amber-100 text-amber-800 border border-amber-200",
  Draft: "bg-stone-100 text-stone-600 border border-stone-200",
  Archived: "bg-stone-200 text-stone-700 border border-stone-300",
};

type PendingAction =
  | { type: "delete"; product: Product }
  | { type: "archive"; product: Product; reason?: string }
  | null;

export default function AdminProductsPage() {
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [selectedCategory, setSelectedCategory] = useState("All Categories");
  const [selectedStatus, setSelectedStatus] = useState("All Status");
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [pendingAction, setPendingAction] = useState<PendingAction>(null);
  const [togglingFeaturedId, setTogglingFeaturedId] = useState<string | null>(null);
  const { toast, show: notify, dismiss: dismissToast } = useAdminToast();

  /* ── Featured Products Count ── */
  const featuredCount = products.filter((p) => p.isFeatured).length;

  /* ── Toggle Featured Status (Max 5) ── */
  const handleToggleFeatured = async (product: Product) => {
    const nextVal = !product.isFeatured;
    if (nextVal) {
      const currentFeaturedCount = products.filter((p) => p.isFeatured).length;
      if (currentFeaturedCount >= 5) {
        notify("Maximum 5 featured products allowed. Remove another product from Featured first.", "error");
        return;
      }
    }

    setTogglingFeaturedId(product.id);
    try {
      const res = await fetch("/api/products", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: product.id, isFeatured: nextVal }),
      });
      const data = await res.json();
      if (data.success) {
        setProducts((prev) =>
          prev.map((p) => (p.id === product.id ? { ...p, isFeatured: nextVal } : p))
        );
        notify(
          nextVal
            ? `"${product.name}" added to Homepage Featured.`
            : `"${product.name}" removed from Homepage Featured.`
        );
      } else {
        notify(data.error || "Failed to update featured status.", "error");
      }
    } catch (err) {
      console.error("Featured toggle failed:", err);
      notify("Failed to update featured status. Check your connection and try again.", "error");
    } finally {
      setTogglingFeaturedId(null);
    }
  };

  // Pagination state (default 10 products per page)
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  // Frontend Preview Modal state
  const [previewProduct, setPreviewProduct] = useState<Product | null>(null);
  const [previewVariantIndex, setPreviewVariantIndex] = useState(0);
  const [previewQuantity, setPreviewQuantity] = useState(1);
  const [previewAddedToCart, setPreviewAddedToCart] = useState(false);

  const [categoriesList, setCategoriesList] = useState<{ id: string; name: string; slug: string; parentId?: string | null; displayOrder?: number }[]>([]);

  const fetchProducts = async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/products");
      const data = await res.json();
      if (data.success && Array.isArray(data.products)) {
        setProducts(data.products);
      } else {
        notify(data.error || "Could not load products.", "error");
      }
    } catch (err) {
      console.error("Failed to load products:", err);
      notify("Could not load products. Check your connection and try again.", "error");
    } finally {
      setLoading(false);
    }
  };

  const fetchCategories = async () => {
    try {
      const res = await fetch("/api/categories");
      const data = await res.json();
      if (data.success && Array.isArray(data.categories)) {
        setCategoriesList(data.categories);
      }
    } catch (err) {
      console.error("Failed to load categories:", err);
    }
  };

  useEffect(() => {
    fetchProducts();
    fetchCategories();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Reset to first page when search/filter changes
  useEffect(() => {
    setCurrentPage(1);
  }, [search, selectedCategory, selectedStatus, pageSize]);

  /* ── Open Frontend Preview Modal ── */
  const handleOpenPreview = (product: Product) => {
    setPreviewProduct(product);
    setPreviewVariantIndex(0);
    setPreviewQuantity(1);
    setPreviewAddedToCart(false);
  };

  /* ── Delete Product (only products never ordered; otherwise the server asks to archive) ── */
  const handleDelete = async (product: Product) => {
    setDeletingId(product.id);
    try {
      const res = await fetch(`/api/products?id=${encodeURIComponent(product.id)}`, {
        method: "DELETE",
      });
      const data = await res.json();
      if (data.success) {
        setProducts((prev) => prev.filter((p) => p.id !== product.id));
        if (previewProduct?.id === product.id) setPreviewProduct(null);
        setPendingAction(null);
        notify(`"${product.name}" was deleted.`);
      } else if (data.code === "has_orders") {
        // Offer the safe alternative right away
        setPendingAction({ type: "archive", product, reason: data.error });
      } else {
        setPendingAction(null);
        notify("Could not delete product: " + (data.error || "Unknown error"), "error");
      }
    } catch (err) {
      console.error("Delete failed:", err);
      setPendingAction(null);
      notify("Failed to delete product. Check your connection and try again.", "error");
    } finally {
      setDeletingId(null);
    }
  };

  /* ── Archive / Restore ── */
  const handleArchive = async (product: Product, archived: boolean) => {
    setBusyId(product.id);
    try {
      const res = await fetch("/api/products", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: product.id, archived }),
      });
      const data = await res.json();
      if (data.success && data.product) {
        setProducts((prev) => prev.map((p) => (p.id === product.id ? data.product : p)));
        if (previewProduct?.id === product.id) setPreviewProduct(null);
        setPendingAction(null);
        notify(
          archived
            ? `"${product.name}" archived. It is hidden from the shop, search and checkout.`
            : `"${product.name}" restored as Unpublished. Publish it from the edit page when ready.`
        );
      } else {
        notify(data.error || "Could not update the product.", "error");
      }
    } catch (err) {
      console.error("Archive failed:", err);
      notify("Could not update the product. Check your connection and try again.", "error");
    } finally {
      setBusyId(null);
    }
  };

  /* ── Duplicate as unpublished draft ── */
  const handleDuplicate = async (product: Product) => {
    setBusyId(product.id);
    try {
      const res = await fetch("/api/products", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "duplicate", id: product.id }),
      });
      const data = await res.json();
      if (data.success && data.product) {
        setProducts((prev) => [data.product, ...prev]);
        notify(`Draft copy "${data.product.name}" created (unpublished, stock 0, no SKU).`);
      } else {
        notify(data.error || "Could not duplicate the product.", "error");
      }
    } catch (err) {
      console.error("Duplicate failed:", err);
      notify("Could not duplicate the product. Check your connection and try again.", "error");
    } finally {
      setBusyId(null);
    }
  };

  const filtered = products.filter((p) => {
    const term = search.toLowerCase().trim();
    const matchesSearch =
      !term ||
      p.name.toLowerCase().includes(term) ||
      p.category.toLowerCase().includes(term) ||
      (p.hsnCode && p.hsnCode.toLowerCase().includes(term)) ||
      (p.id && p.id.toLowerCase().includes(term));

    const matchesCategory =
      selectedCategory === "All Categories" || p.category === selectedCategory;

    const currentStatus = p.status || (p.inStock ? "Published" : "Unpublished");
    const matchesStatus =
      selectedStatus === "All Status"
        ? currentStatus !== "Archived" // archived products live in their own view
        : selectedStatus === "Featured"
        ? Boolean(p.isFeatured)
        : currentStatus === selectedStatus;

    return matchesSearch && matchesCategory && matchesStatus;
  });

  // Calculate Pagination Slices
  const totalFiltered = filtered.length;
  const totalPages = Math.max(1, Math.ceil(totalFiltered / pageSize));
  const validCurrentPage = Math.min(currentPage, totalPages);
  const startIndex = (validCurrentPage - 1) * pageSize;
  const endIndex = Math.min(startIndex + pageSize, totalFiltered);
  const paginatedProducts = filtered.slice(startIndex, endIndex);

  // Smart compact pagination items (e.g. 1, 2, 3 ... 18) so numbers don't stretch across screen
  const paginationItems: (number | string)[] = (() => {
    if (totalPages <= 5) {
      return Array.from({ length: totalPages }, (_, i) => i + 1);
    }
    if (validCurrentPage <= 3) {
      return [1, 2, 3, "...", totalPages];
    }
    if (validCurrentPage >= totalPages - 2) {
      return [1, "...", totalPages - 2, totalPages - 1, totalPages];
    }
    return [1, "...", validCurrentPage - 1, validCurrentPage, validCurrentPage + 1, "...", totalPages];
  })();

  // Active variant for the storefront preview
  const previewVariants: ProductVariant[] =
    previewProduct?.variants && previewProduct.variants.length > 0
      ? previewProduct.variants
      : previewProduct
      ? [{ size: previewProduct.weight || "Standard", price: previewProduct.price, mrp: previewProduct.mrp || previewProduct.originalPrice }]
      : [];

  const activeVariant = previewVariants[previewVariantIndex] || previewVariants[0] || {
    size: previewProduct?.weight || "Standard",
    price: previewProduct?.price || 0,
    mrp: previewProduct?.mrp || previewProduct?.originalPrice || 0,
  };

  const activePrice = Number(activeVariant.price) || Number(previewProduct?.price) || 0;
  const activeMrp = Number(activeVariant.mrp) || Number(previewProduct?.mrp) || Number(previewProduct?.originalPrice) || 0;
  const discountPercent =
    activeMrp > activePrice ? Math.round(((activeMrp - activePrice) / activeMrp) * 100) : 0;

  return (
    <AdminShell title="Products">
      <AdminToast toast={toast} onDismiss={dismissToast} />

      <ConfirmDialog
        open={pendingAction?.type === "delete"}
        tone="danger"
        title={`Delete "${pendingAction?.product.name ?? ""}" permanently?`}
        description="This removes the product and its details for good. Products that appear on any order can't be deleted; archive them instead."
        confirmLabel="Delete permanently"
        busy={Boolean(pendingAction && deletingId === pendingAction.product.id)}
        onConfirm={() => pendingAction && handleDelete(pendingAction.product)}
        onCancel={() => setPendingAction(null)}
      />
      <ConfirmDialog
        open={pendingAction?.type === "archive"}
        title={`Archive "${pendingAction?.product.name ?? ""}"?`}
        description={
          <>
            {pendingAction?.type === "archive" && pendingAction.reason && (
              <span className="block mb-2 text-amber-800">{pendingAction.reason}</span>
            )}
            Archived products are hidden from the shop, search, sitemap and checkout, and lose their
            Featured slot. Orders and history are kept. You can restore it later from the Archived view.
          </>
        }
        confirmLabel="Archive product"
        busy={Boolean(pendingAction && busyId === pendingAction.product.id)}
        onConfirm={() => pendingAction && handleArchive(pendingAction.product, true)}
        onCancel={() => setPendingAction(null)}
      />

      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-6">
        <div>
          <h1 className="text-xl font-bold text-[#0F2942]">Products</h1>
          <p className="text-sm text-stone-500">
            Manage your product inventory, pack size pricing, and live storefront display.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Link
            href="/admin/inventory"
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-stone-200 bg-white hover:bg-stone-50 text-stone-700 text-sm font-semibold transition"
          >
            <Boxes className="w-4 h-4" aria-hidden="true" /> Inventory
          </Link>
          <Link
            href="/admin/products/import"
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-stone-200 bg-white hover:bg-stone-50 text-stone-700 text-sm font-semibold transition"
          >
            <Upload className="w-4 h-4" aria-hidden="true" /> Import CSV
          </Link>
          <button
            onClick={fetchProducts}
            title="Refresh Products from DB"
            aria-label="Refresh products"
            className="p-2.5 rounded-xl border border-stone-200 bg-white hover:bg-stone-50 text-stone-600 transition"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin text-[#0284C7]" : ""}`} />
          </button>
          <Link
            href="/admin/products/new"
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#0284C7] hover:bg-[#0369A1] text-white text-sm font-semibold transition-all shadow-md hover:shadow-lg"
          >
            <Plus className="w-4 h-4" /> Add Product
          </Link>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-col sm:flex-row gap-3 mb-4">
        <div className="relative flex-1 max-w-xs">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[#736C66]" />
          <input
            type="text"
            placeholder="Search products or HSN code..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-9 pr-4 py-2 text-sm rounded-lg border border-stone-200 bg-white focus:outline-none focus:border-[#0284C7] transition"
          />
        </div>
        <select
          aria-label="Filter by category"
          value={selectedCategory}
          onChange={(e) => setSelectedCategory(e.target.value)}
          className="px-3 py-2 text-sm rounded-lg border border-stone-200 bg-white text-stone-600 focus:outline-none focus:border-[#0284C7]"
        >
          <option value="All Categories">All Categories</option>
          {flattenCategoryTree(categoriesList).map((c) => (
            <option key={c.id} value={c.name}>
              {c.depth === 1 ? `  ↳ ${c.label}` : c.label}
            </option>
          ))}
        </select>
        <select
          aria-label="Filter by status"
          value={selectedStatus}
          onChange={(e) => setSelectedStatus(e.target.value)}
          className="px-3 py-2 text-sm rounded-lg border border-stone-200 bg-white text-stone-600 focus:outline-none focus:border-[#0284C7]"
        >
          <option value="All Status">All Status</option>
          <option value="Published">Published</option>
          <option value="Unpublished">Unpublished</option>
          <option value="Archived">Archived ({products.filter((p) => p.status === "Archived").length})</option>
          <option value="Featured">⭐ Featured ({featuredCount}/5)</option>
        </select>
      </div>

      {/* Products Table */}
      <div className="bg-white rounded-2xl border border-stone-100 shadow-sm overflow-hidden">
        {loading ? (
          <div className="p-12 text-center text-[#736C66] flex flex-col items-center justify-center gap-2">
            <Loader2 className="w-6 h-6 animate-spin text-[#0284C7]" />
            <span className="text-sm">Loading products from database...</span>
          </div>
        ) : filtered.length === 0 ? (
          <div className="p-12 text-center text-[#736C66]">
            <p className="font-semibold text-stone-600 mb-1">No products found</p>
            <p className="text-xs text-[#736C66] mb-4">Try adjusting your search or add a new product.</p>
            <Link
              href="/admin/products/new"
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#0284C7] text-white text-xs font-semibold"
            >
              <Plus className="w-3.5 h-3.5" /> Add Product
            </Link>
          </div>
        ) : (
          <>
            {/* Mobile Card View */}
            <div className="md:hidden divide-y divide-stone-100">
              {paginatedProducts.map((p) => {
                const status = p.status || (p.inStock ? "Published" : "Unpublished");
                const displayMrp = p.mrp || p.originalPrice || p.price;
                return (
                  <div key={p.id} className="p-4 space-y-3">
                    <div className="flex items-start gap-3">
                      <img
                        src={p.image || "/images/buddy/prod-bouquet.png"}
                        alt={p.displayName || p.name}
                        onClick={() => handleOpenPreview(p)}
                        className="w-14 h-14 rounded-xl object-contain border border-stone-200 bg-white p-0.5 shrink-0 cursor-pointer"
                      />
                      <div className="flex-1 min-w-0">
                        <div className="flex items-start justify-between gap-2">
                          <h3 className="font-bold text-sm text-[#0F2942] leading-snug">
                            {p.displayName || p.name}
                          </h3>
                          <span
                            className={`shrink-0 text-[11px] px-2 py-0.5 rounded-full font-semibold ${
                              STATUS_COLORS[status] || "bg-stone-100 text-stone-600"
                            }`}
                          >
                            {status}
                          </span>
                        </div>
                        <p className="text-xs text-stone-500 mt-0.5">
                          {p.category}{p.weight ? ` · ${p.weight}` : ""}
                        </p>
                        <div className="flex items-center gap-3 mt-1.5 text-xs">
                          <span className="font-bold text-[#0284C7] text-sm">₹{p.price}</span>
                          {displayMrp > p.price && (
                            <span className="text-stone-400 line-through">₹{displayMrp}</span>
                          )}
                          <span
                            className={`font-semibold ${
                              (p.stock !== undefined ? p.stock === 0 : !p.inStock) ? "text-red-500" : "text-stone-700"
                            }`}
                          >
                            Stock: {p.stock !== undefined ? p.stock : p.inStock ? "In Stock" : "Out"}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="grid grid-cols-3 gap-2 pt-1">
                      <Link
                        href={`/admin/products/edit/${p.id}`}
                        className="min-h-[38px] px-2.5 py-1.5 rounded-xl bg-[#0284C7] text-white text-xs font-semibold flex items-center justify-center gap-1.5 shadow-2xs"
                      >
                        <Edit2 className="w-3.5 h-3.5" /> Edit
                      </Link>
                      <button
                        type="button"
                        onClick={() => handleOpenPreview(p)}
                        className="min-h-[38px] px-2.5 py-1.5 rounded-xl bg-[#E0F2FE] text-[#0F2942] text-xs font-semibold flex items-center justify-center gap-1.5"
                      >
                        <Eye className="w-3.5 h-3.5" /> Preview
                      </button>
                      <button
                        type="button"
                        onClick={() => handleToggleFeatured(p)}
                        disabled={togglingFeaturedId === p.id}
                        className={`min-h-[38px] px-2.5 py-1.5 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 border ${
                          p.isFeatured
                            ? "bg-amber-50 border-amber-300 text-amber-800"
                            : "bg-white border-stone-200 text-stone-700"
                        }`}
                      >
                        {togglingFeaturedId === p.id ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Star className={`w-3.5 h-3.5 ${p.isFeatured ? "fill-amber-400 text-amber-500" : ""}`} />
                        )}
                        {p.isFeatured ? "Featured" : "Feature"}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDuplicate(p)}
                        disabled={busyId === p.id}
                        className="min-h-[38px] px-2.5 py-1.5 rounded-xl bg-stone-100 text-stone-700 text-xs font-semibold flex items-center justify-center gap-1.5 disabled:opacity-50"
                      >
                        <Copy className="w-3.5 h-3.5" /> Copy
                      </button>
                      {p.status === "Archived" ? (
                        <button
                          type="button"
                          onClick={() => handleArchive(p, false)}
                          disabled={busyId === p.id}
                          className="min-h-[38px] px-2.5 py-1.5 rounded-xl bg-emerald-50 text-emerald-700 text-xs font-semibold flex items-center justify-center gap-1.5 disabled:opacity-50"
                        >
                          <ArchiveRestore className="w-3.5 h-3.5" /> Restore
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setPendingAction({ type: "archive", product: p })}
                          disabled={busyId === p.id}
                          className="min-h-[38px] px-2.5 py-1.5 rounded-xl bg-stone-100 text-stone-700 text-xs font-semibold flex items-center justify-center gap-1.5 disabled:opacity-50"
                        >
                          <Archive className="w-3.5 h-3.5" /> Archive
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setPendingAction({ type: "delete", product: p })}
                        disabled={deletingId === p.id}
                        className="min-h-[38px] px-2.5 py-1.5 rounded-xl bg-red-50 text-red-600 text-xs font-semibold flex items-center justify-center gap-1.5 disabled:opacity-50"
                      >
                        {deletingId === p.id ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Trash2 className="w-3.5 h-3.5" />
                        )}
                        Delete
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Desktop Table View */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-stone-100 bg-stone-50">
                  <th className="text-left text-xs font-semibold text-stone-500 px-4 py-3 uppercase tracking-wider">
                    Image
                  </th>
                  <th className="text-left text-xs font-semibold text-stone-500 px-4 py-3 uppercase tracking-wider">
                    Product Name
                  </th>
                  <th className="text-left text-xs font-semibold text-stone-500 px-4 py-3 uppercase tracking-wider">
                    Category
                  </th>
                  <th className="text-left text-xs font-semibold text-stone-500 px-4 py-3 uppercase tracking-wider">
                    Variant
                  </th>
                  <th className="text-right text-xs font-semibold text-stone-500 px-4 py-3 uppercase tracking-wider">
                    MRP
                  </th>
                  <th className="text-right text-xs font-semibold text-stone-500 px-4 py-3 uppercase tracking-wider">
                    Selling Price
                  </th>
                  <th className="text-right text-xs font-semibold text-stone-500 px-4 py-3 uppercase tracking-wider">
                    Stock
                  </th>
                  <th className="text-left text-xs font-semibold text-stone-500 px-4 py-3 uppercase tracking-wider">
                    Status
                  </th>
                  <th className="text-center text-xs font-semibold text-stone-500 px-4 py-3 uppercase tracking-wider">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-50">
                {paginatedProducts.map((p) => {
                  const status = p.status || (p.inStock ? "Published" : "Unpublished");
                  const displayMrp = p.mrp || p.originalPrice || p.price;
                  return (
                    <tr key={p.id} className="hover:bg-stone-50/50 transition-colors">
                      <td className="px-4 py-3">
                        <div
                          className="w-10 h-10 rounded-lg overflow-hidden border border-stone-200 bg-white relative cursor-pointer flex items-center justify-center p-0.5"
                          onClick={() => handleOpenPreview(p)}
                          title="Click to Preview Frontend View"
                        >
                          <img
                            src={p.image || "/images/buddy/prod-bouquet.png"}
                            alt={p.displayName || p.name}
                            className="object-contain w-full h-full hover:scale-110 transition-transform"
                          />
                        </div>
                      </td>
                      <td className="px-4 py-3 font-semibold text-[#0F2942]">
                        <div
                          className="hover:text-[#0284C7] cursor-pointer transition-colors"
                          onClick={() => handleOpenPreview(p)}
                          title="Click to Preview Frontend View"
                        >
                          {p.displayName || p.name}
                        </div>
                        <div className="flex items-center gap-1.5 mt-0.5 flex-wrap">
                          {p.isFeatured && (
                            <span
                              className="text-[10px] text-amber-800 bg-amber-50 border border-amber-200 px-1.5 py-0.5 rounded font-semibold inline-flex items-center gap-1"
                              title="Featured on Homepage Customer Favorites"
                            >
                              <Star className="w-2.5 h-2.5 fill-amber-400 text-amber-500" /> Featured
                            </span>
                          )}
                          {p.badge && p.badge.toLowerCase().trim() === "signature" && (
                            <span className="text-[10px] text-brand-primary bg-brand-primaryLight border border-brand-cream200 px-1.5 py-0.5 rounded font-normal">
                              Signature
                            </span>
                          )}
                          {p.hsnCode && (
                            <span
                              className="text-[10px] text-stone-500 bg-stone-100 border border-stone-200 px-1.5 py-0.5 rounded font-mono font-normal"
                              title="HSN Code"
                            >
                              HSN: {p.hsnCode}
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-stone-500">{p.category}</td>
                      <td className="px-4 py-3 text-stone-500">{p.weight || "—"}</td>
                      <td className="px-4 py-3 text-right text-stone-500">₹{displayMrp}</td>
                      <td className="px-4 py-3 text-right font-semibold text-[#0284C7]">
                        ₹{p.price}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <span
                          className={`font-semibold ${
                            (p.stock !== undefined ? p.stock === 0 : !p.inStock) ? "text-red-500" : "text-stone-700"
                          }`}
                        >
                          {p.stock !== undefined ? p.stock : p.inStock ? "In Stock" : "Out"}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`text-xs px-2.5 py-1 rounded-full font-semibold ${
                            STATUS_COLORS[status] || "bg-stone-100 text-stone-600"
                          }`}
                        >
                          {status}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center justify-center gap-1.5">
                          {/* 0. Featured Star Toggle */}
                          <button
                            type="button"
                            onClick={() => handleToggleFeatured(p)}
                            disabled={togglingFeaturedId === p.id}
                            title={
                              p.isFeatured
                                ? "Homepage Featured (Click to remove)"
                                : `Feature on Homepage (${featuredCount}/5 slots filled)`
                            }
                            className={`p-1.5 rounded-lg transition-colors ${
                              p.isFeatured
                                ? "bg-amber-50 text-amber-500 hover:bg-amber-100"
                                : "text-stone-300 hover:text-amber-500 hover:bg-amber-50"
                            }`}
                          >
                            {togglingFeaturedId === p.id ? (
                              <Loader2 className="w-4 h-4 animate-spin text-amber-500" />
                            ) : (
                              <Star className={`w-4 h-4 ${p.isFeatured ? "fill-amber-400 text-amber-500" : ""}`} />
                            )}
                          </button>

                          {/* 1. Preview Eye Icon -> Exact Frontend Store View */}
                          <button
                            onClick={() => handleOpenPreview(p)}
                            title="Frontend Live Preview"
                            className="p-1.5 rounded-lg hover:bg-brand-primaryLight text-stone-500 hover:text-[#0284C7] transition-colors"
                          >
                            <Eye className="w-4 h-4" />
                          </button>

                          {/* 2. Edit Pencil Icon -> Full Page Add/Edit View */}
                          <Link
                            href={`/admin/products/edit/${p.id}`}
                            title="Edit Product (Full Page)"
                            className="p-1.5 rounded-lg hover:bg-brand-primaryLight text-stone-500 hover:text-[#0284C7] transition-colors inline-flex items-center justify-center"
                          >
                            <Edit2 className="w-4 h-4" />
                          </Link>

                          {/* 3. Duplicate as draft */}
                          <button
                            type="button"
                            onClick={() => handleDuplicate(p)}
                            disabled={busyId === p.id}
                            title="Duplicate as unpublished draft"
                            aria-label={`Duplicate ${p.name}`}
                            className="p-1.5 rounded-lg hover:bg-brand-primaryLight text-stone-500 hover:text-[#0284C7] transition-colors disabled:opacity-50"
                          >
                            {busyId === p.id ? <Loader2 className="w-4 h-4 animate-spin" /> : <Copy className="w-4 h-4" />}
                          </button>

                          {/* 4. Archive / Restore */}
                          {p.status === "Archived" ? (
                            <button
                              type="button"
                              onClick={() => handleArchive(p, false)}
                              disabled={busyId === p.id}
                              title="Restore (comes back as Unpublished)"
                              aria-label={`Restore ${p.name}`}
                              className="p-1.5 rounded-lg hover:bg-emerald-50 text-stone-500 hover:text-emerald-700 transition-colors disabled:opacity-50"
                            >
                              <ArchiveRestore className="w-4 h-4" />
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setPendingAction({ type: "archive", product: p })}
                              disabled={busyId === p.id}
                              title="Archive (hide from the shop, keep history)"
                              aria-label={`Archive ${p.name}`}
                              className="p-1.5 rounded-lg hover:bg-stone-100 text-stone-500 hover:text-stone-800 transition-colors disabled:opacity-50"
                            >
                              <Archive className="w-4 h-4" />
                            </button>
                          )}

                          {/* 5. Delete (only never-ordered products) */}
                          <button
                            type="button"
                            onClick={() => setPendingAction({ type: "delete", product: p })}
                            disabled={deletingId === p.id}
                            title="Delete Product"
                            aria-label={`Delete ${p.name}`}
                            className="p-1.5 rounded-lg hover:bg-red-50 text-[#736C66] hover:text-red-500 transition-colors"
                          >
                            {deletingId === p.id ? (
                              <Loader2 className="w-4 h-4 animate-spin text-red-500" />
                            ) : (
                              <Trash2 className="w-4 h-4" />
                            )}
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            </div>
          </>
        )}

        {/* ── PAGINATION BAR ── */}
        <div className="px-5 py-3.5 border-t border-stone-150 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-stone-500 bg-stone-50/50">
          <div className="flex items-center gap-3">
            <span>
              Showing <span className="font-semibold text-stone-800">{totalFiltered === 0 ? 0 : startIndex + 1}</span> to{" "}
              <span className="font-semibold text-stone-800">{endIndex}</span> of{" "}
              <span className="font-semibold text-stone-800">{totalFiltered}</span> products
            </span>

            <div className="flex items-center gap-1.5 ml-2 border-l border-stone-200 pl-3">
              <span className="text-[#736C66]">Per page:</span>
              <select
                aria-label="Products per page"
                value={pageSize}
                onChange={(e) => {
                  setPageSize(Number(e.target.value));
                  setCurrentPage(1);
                }}
                className="px-2 py-1 rounded-lg border border-stone-200 bg-white text-stone-700 text-xs focus:outline-none focus:border-[#0284C7]"
              >
                <option value={10}>10</option>
                <option value={20}>20</option>
                <option value={50}>50</option>
              </select>
            </div>
          </div>

          {/* Pagination Controls */}
          {totalPages > 1 && (
            <div className="flex items-center gap-1.5">
              <button
                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                disabled={validCurrentPage === 1}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-stone-200 bg-white text-stone-600 hover:bg-stone-50 disabled:opacity-40 disabled:cursor-not-allowed transition font-medium text-xs cursor-pointer"
              >
                <ChevronLeft className="w-3.5 h-3.5" /> Previous
              </button>

              <div className="flex items-center gap-1">
                {paginationItems.map((item, idx) =>
                  typeof item === "number" ? (
                    <button
                      key={item}
                      onClick={() => setCurrentPage(item)}
                      className={`w-8 h-8 rounded-xl text-xs font-bold transition flex items-center justify-center cursor-pointer ${
                        validCurrentPage === item
                          ? "bg-[#0284C7] text-white shadow-xs"
                          : "bg-white border border-stone-200 text-stone-600 hover:bg-stone-50"
                      }`}
                    >
                      {item}
                    </button>
                  ) : (
                    <span
                      key={`ellipsis-${idx}`}
                      className="w-6 text-center text-xs text-[#736C66] font-bold select-none"
                    >
                      ...
                    </span>
                  )
                )}
              </div>

              <button
                onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                disabled={validCurrentPage === totalPages}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-stone-200 bg-white text-stone-600 hover:bg-stone-50 disabled:opacity-40 disabled:cursor-not-allowed transition font-medium text-xs cursor-pointer"
              >
                Next <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>
      </div>

      {/* ──────────────────────────────────────────────────────────
          FRONTEND LIVE REPLICA PREVIEW MODAL
      ────────────────────────────────────────────────────────── */}
      {previewProduct && (
        <div className="fixed inset-0 z-50 bg-black/65 backdrop-blur-xs flex items-center justify-center p-3 sm:p-6 animate-enter">
          <div className="bg-white rounded-3xl max-w-5xl w-full overflow-hidden shadow-2xl border border-stone-200 flex flex-col max-h-[92vh]">
            
            {/* Browser / Device Chrome Header Bar */}
            <div className="px-5 py-3.5 border-b border-stone-200 bg-stone-100/90 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                {/* Window Dots */}
                <div className="flex items-center gap-1.5">
                  <div className="w-3 h-3 rounded-full bg-red-400" />
                  <div className="w-3 h-3 rounded-full bg-amber-400" />
                  <div className="w-3 h-3 rounded-full bg-brand-gold" />
                </div>

                {/* Mock URL Bar */}
                <div className="hidden sm:flex items-center gap-2 bg-white px-3.5 py-1.5 rounded-xl border border-stone-200 text-xs text-stone-600 shadow-2xs font-mono">
                  <Lock className="w-3 h-3 text-brand-primary" />
                  <span>{(process.env.NEXT_PUBLIC_SITE_URL || "")}/product/{previewProduct.slug}</span>
                </div>
              </div>

              {/* Status Badge + Actions */}
              <div className="flex items-center gap-2.5">
                {previewProduct.status === "Archived" ? (
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-bold bg-stone-200 text-stone-700 border border-stone-300">
                    <Archive className="w-3 h-3" /> Archived (hidden from the shop)
                  </span>
                ) : previewProduct.status === "Unpublished" ? (
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-bold bg-amber-100 text-amber-800 border border-amber-300">
                    <EyeOff className="w-3 h-3" /> Unpublished (CRM Preview Only)
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-bold bg-brand-primaryLight text-brand-primaryDark border border-brand-gold">
                    <Globe className="w-3 h-3" /> Live on Storefront
                  </span>
                )}

                {/* Full-Page Edit Shortcut */}
                <Link
                  href={`/admin/products/edit/${previewProduct.id}`}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#0284C7] hover:bg-[#0369A1] text-white text-xs font-bold transition shadow-xs"
                >
                  <Edit2 className="w-3.5 h-3.5" />
                  <span>Edit in Full Page</span>
                </Link>

                {/* Open live in browser tab */}
                <Link
                  href={`/product/${previewProduct.slug}`}
                  target="_blank"
                  className="hidden md:inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border border-stone-200 bg-white hover:bg-stone-50 text-stone-600 text-xs font-semibold transition"
                  title="Open in new browser tab"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                </Link>

                {/* Close Button */}
                <button
                  onClick={() => setPreviewProduct(null)}
                  className="p-1.5 rounded-xl hover:bg-stone-200/80 text-stone-500 hover:text-stone-800 transition"
                  title="Close Preview"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* Storefront Page Content Replica */}
            <div className="flex-1 overflow-y-auto bg-stone-50/50 p-4 sm:p-8 space-y-6">
              
              {/* Breadcrumb Bar */}
              <nav aria-label="Breadcrumb" className="text-xs text-stone-500 flex items-center gap-2">
                <span className="hover:text-stone-800">Home</span>
                <span>/</span>
                <span className="hover:text-stone-800">{previewProduct.category}</span>
                <span>/</span>
                <span className="text-[#0F2942] font-semibold">{previewProduct.name}</span>
              </nav>

              {/* Main Product Card Replica */}
              <div className="bg-white rounded-3xl p-6 sm:p-10 border border-stone-200/80 shadow-md grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12">
                
                {/* Left: Product Image & Badges */}
                <div className="lg:col-span-5 flex flex-col items-center justify-center bg-[#faf8f5] rounded-2xl p-6 sm:p-8 border border-stone-100 relative">
                  <div className="relative w-full aspect-square max-w-sm rounded-xl overflow-hidden flex items-center justify-center">
                    <img
                      src={previewProduct.image || "/images/buddy/prod-bouquet.png"}
                      alt={previewProduct.name}
                      className="object-contain w-full h-full max-h-80 hover:scale-105 transition-transform duration-300"
                    />
                  </div>

                </div>

                {/* Right: Info, Price, Interactive Variants & Cart */}
                <div className="lg:col-span-7 flex flex-col justify-between space-y-6">
                  <div>
                    {/* Category & Stars & HSN */}
                    <div className="flex items-center gap-2.5 mb-2 flex-wrap">
                      <span className="text-xs font-bold uppercase tracking-wider text-brand-primaryDark bg-brand-primaryLight px-2.5 py-1 rounded-md">
                        {previewProduct.category}
                      </span>
                      {previewProduct.badge && previewProduct.badge.toLowerCase().trim() === "signature" && (
                        <span className="text-xs font-bold text-brand-primary bg-brand-primaryLight/70 border border-brand-gold px-2.5 py-1 rounded-md">
                          Signature
                        </span>
                      )}
                      {previewProduct.hsnCode && (
                        <span className="text-xs font-mono text-stone-600 bg-stone-100 border border-stone-200 px-2.5 py-1 rounded-md">
                          HSN: {previewProduct.hsnCode}
                        </span>
                      )}
                      {previewProduct.reviewCount > 0 && previewProduct.rating > 0 && (
                        <div className="flex items-center text-amber-500 text-xs ml-1 font-semibold">
                          <Star className="w-4 h-4 fill-current mr-1" />
                          <span className="text-stone-800 font-bold">{previewProduct.rating}</span>
                          <span className="text-[#736C66] ml-1">
                            ({previewProduct.reviewCount} reviews)
                          </span>
                        </div>
                      )}
                    </div>

                    {/* Product Title */}
                    <h1 className="font-serif text-3xl sm:text-4xl font-bold text-[#0F2942] tracking-tight mb-1">
                      {previewProduct.name}
                    </h1>
                    <p className="text-xs text-stone-500 font-medium mb-4">
                      Pack Size: <span className="font-semibold text-stone-700">{activeVariant.size || previewProduct.weight}</span>
                    </p>

                    {/* Price Display */}
                    <div className="flex items-baseline gap-3 mb-5 pb-5 border-b border-stone-100">
                      <span className="font-serif text-3xl sm:text-4xl font-bold text-[#0F2942]">
                        ₹ {activePrice}
                      </span>
                      {activeMrp > 0 && activeMrp > activePrice && (
                        <span className="text-base text-[#736C66] line-through">
                          ₹ {activeMrp}
                        </span>
                      )}
                      {discountPercent > 0 && (
                        <span className="text-xs font-bold text-red-600 bg-red-50 border border-red-200 px-2 py-0.5 rounded">
                          {discountPercent}% OFF
                        </span>
                      )}
                      <span className="text-xs text-brand-primary bg-brand-primaryLight font-semibold px-2.5 py-1 rounded-md">
                        Inclusive of all taxes
                      </span>
                    </div>

                    {/* Description */}
                    {previewProduct.description && (
                      <p className="text-sm text-stone-600 leading-relaxed mb-6">
                        {previewProduct.description}
                      </p>
                    )}

                    {/* Key Highlights & Benefits (Key Points) */}
                    {previewProduct.benefits && previewProduct.benefits.length > 0 && (
                      <div className="space-y-2 mb-6 bg-stone-50/70 p-4 rounded-2xl border border-stone-100">
                        <h3 className="text-xs font-bold text-stone-800 uppercase tracking-wider">
                          Key Highlights &amp; Benefits
                        </h3>
                        <div className="space-y-1.5">
                          {previewProduct.benefits.map((b, i) => (
                            <div key={i} className="flex items-start gap-2 text-xs text-stone-700">
                              <CheckCircle className="w-3.5 h-3.5 text-[#0284C7] mt-0.5 shrink-0" />
                              <span>{b}</span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Interactive Pack Sizes & Add to Cart */}
                  <div className="space-y-5 pt-2 border-t border-stone-100">
                    {/* Pack Size / Variant Selector */}
                    <div>
                      <div className="flex items-center justify-between mb-2">
                        <label className="block text-xs font-bold text-stone-700 uppercase tracking-wider">
                          Select Pack Size / Quantity
                        </label>
                        <span className="text-xs text-[#0284C7] font-bold">
                          Selected: {activeVariant.size} (₹{activePrice})
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center gap-2.5">
                        {previewVariants.map((v, i) => (
                          <button
                            key={i}
                            type="button"
                            onClick={() => setPreviewVariantIndex(i)}
                            className={`px-4 py-2.5 rounded-xl text-xs font-semibold border transition-all cursor-pointer ${
                              previewVariantIndex === i
                                ? "border-[#0284C7] bg-[#E0F2FE] text-[#0284C7] ring-2 ring-[#0284C7]/20 font-bold shadow-xs"
                                : "border-stone-200 bg-white text-stone-700 hover:border-stone-300"
                            }`}
                          >
                            <span>{v.size}</span>
                            {v.price && (
                              <span className="ml-1.5 opacity-80 font-normal">
                                - ₹{v.price}
                              </span>
                            )}
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Quantity & Add to Cart button */}
                    <div className="flex items-center gap-4 pt-1">
                      <div className="flex items-center border border-stone-200 rounded-2xl bg-white shadow-2xs overflow-hidden">
                        <button
                          type="button"
                          onClick={() => setPreviewQuantity((q) => Math.max(1, q - 1))}
                          className="px-4 py-3 text-stone-600 hover:bg-stone-100 font-bold text-base transition-colors"
                        >
                          -
                        </button>
                        <span className="w-10 text-center font-bold text-sm text-stone-900">
                          {previewQuantity}
                        </span>
                        <button
                          type="button"
                          onClick={() => setPreviewQuantity((q) => q + 1)}
                          className="px-4 py-3 text-stone-600 hover:bg-stone-100 font-bold text-base transition-colors"
                        >
                          +
                        </button>
                      </div>

                      <button
                        type="button"
                        onClick={() => {
                          setPreviewAddedToCart(true);
                          setTimeout(() => setPreviewAddedToCart(false), 2500);
                        }}
                        className="flex-1 py-3.5 px-6 rounded-2xl bg-[#0284C7] hover:bg-[#0369A1] active:scale-98 text-white font-semibold text-sm sm:text-base flex items-center justify-center gap-2.5 shadow-md hover:shadow-lg transition-all duration-200"
                      >
                        {previewAddedToCart ? (
                          <>
                            <Check className="w-5 h-5 text-brand-gold" />
                            <span>Added to Basket!</span>
                          </>
                        ) : (
                          <>
                            <ShoppingBag className="w-5 h-5" />
                            <span>Add to Cart – ₹{activePrice * previewQuantity}</span>
                          </>
                        )}
                      </button>
                    </div>

                  </div>

                </div>
              </div>

            </div>

            {/* Modal Bottom Bar */}
            <div className="px-6 py-3.5 bg-stone-50 border-t border-stone-200 flex items-center justify-between text-xs text-stone-500">
              <span className="font-medium">
                Storefront View Mode · Product ID: <span className="font-mono text-stone-700">{previewProduct.id}</span>
              </span>
              <div className="flex items-center gap-2">
                <Link
                  href={`/admin/products/edit/${previewProduct.id}`}
                  className="px-4 py-2 rounded-xl bg-white border border-stone-300 hover:bg-stone-50 text-[#0F2942] font-bold transition flex items-center gap-1.5"
                >
                  <Edit2 className="w-3.5 h-3.5" /> Full-Page Edit
                </Link>
                <button
                  onClick={() => setPreviewProduct(null)}
                  className="px-4 py-2 rounded-xl bg-[#0284C7] hover:bg-[#0369A1] text-white font-bold transition"
                >
                  Close Preview
                </button>
              </div>
            </div>

          </div>
        </div>
      )}
    </AdminShell>
  );
}
