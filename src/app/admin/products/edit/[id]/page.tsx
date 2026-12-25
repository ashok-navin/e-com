"use client";
import React, { useState, useEffect, useCallback, useMemo } from "react";
import { AdminShell } from "@/components/admin/AdminShell";
import { flattenCategoryTree } from "@/lib/category-tree";
import { ProductAiStudioPanel } from "@/components/admin/ProductAiStudioPanel";
import { useParams } from "next/navigation";
import { Upload, Plus, X, ArrowLeft, Loader2, AlertCircle, Trash2, Globe, EyeOff, Lock, Star, Archive } from "lucide-react";
import Link from "next/link";
import { SaveBar, SaveState } from "../../_components/SaveBar";
import { useUnsavedChangesGuard } from "../../_components/useUnsavedChangesGuard";

/* ── Field wrapper — defined OUTSIDE component to prevent re-mount on each keystroke ── */
const Field = ({
  label,
  required,
  children,
}: {
  label: string;
  required?: boolean;
  children: React.ReactNode;
}) => (
  <div>
    <label className="block text-xs font-semibold text-stone-700 mb-1.5">
      {label}{" "}
      {required && <span className="text-red-500">*</span>}
    </label>
    {children}
  </div>
);

const inputCls =
  "w-full px-3.5 py-2.5 text-sm rounded-xl border border-stone-200 bg-stone-50/50 text-[#0F2942] focus:outline-none focus:border-[#0284C7] focus:bg-white focus:ring-2 focus:ring-[#0284C7]/10 transition-all";

interface VariantFormItem {
  size: string;
  price: string;
  mrp: string;
  sku: string;
}

export default function EditProductPage() {
  const params = useParams();
  const productId = params?.id as string;

  /* ── Form state ── */
  const [loadingProduct, setLoadingProduct] = useState(true);
  const [name, setName] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [offerLabel, setOfferLabel] = useState("");
  const [offerBadge, setOfferBadge] = useState("");
  const [collectionTagsText, setCollectionTagsText] = useState("");
  const [slug, setSlug] = useState("");
  const [category, setCategory] = useState("Daily Essentials");
  const [description, setDescription] = useState("");
  const [nameTa, setNameTa] = useState("");
  const [descriptionTa, setDescriptionTa] = useState("");
  const [stock, setStock] = useState("");
  const [hsnCode, setHsnCode] = useState("");
  const [usageDurationDays, setUsageDurationDays] = useState("");
  const [status, setStatus] = useState<"Published" | "Unpublished" | "Archived">("Published");
  const [isFeatured, setIsFeatured] = useState(false);
  const [isGiftIdea, setIsGiftIdea] = useState(false);
  const [featuredCount, setFeaturedCount] = useState(0);
  const [salesCountMode, setSalesCountMode] = useState<"website" | "manual">("website");
  const [manualSalesCount, setManualSalesCount] = useState<string>("0");
  const [variants, setVariants] = useState<VariantFormItem[]>([
    { size: "", price: "", mrp: "", sku: "" },
  ]);
  const [keyPoints, setKeyPoints] = useState<string[]>([""]);
  const [metaTitle, setMetaTitle] = useState("");
  const [metaDesc, setMetaDesc] = useState("");
  const [isMetaTitleCustom, setIsMetaTitleCustom] = useState(false);
  const [isMetaDescCustom, setIsMetaDescCustom] = useState(false);
  const [images, setImages] = useState<{ url: string; preview?: string }[]>([]);
  const [uploading, setUploading] = useState(false);
  const [saveState, setSaveState] = useState<SaveState>({ kind: "idle" });
  const [errorMessage, setErrorMessage] = useState("");
  const [featuredNotice, setFeaturedNotice] = useState("");
  const [categoriesList, setCategoriesList] = useState<{ id: string; name: string; slug: string; parentId?: string | null; displayOrder?: number }[]>([]);

  useEffect(() => {
    fetch("/api/categories")
      .then((res) => res.json())
      .then((data) => {
        if (data.success && Array.isArray(data.categories)) {
          setCategoriesList(data.categories);
        }
      })
      .catch((err) => console.error("Failed to load categories:", err));

    fetch("/api/products")
      .then((res) => res.json())
      .then((data) => {
        if (data.success && Array.isArray(data.products)) {
          const count = data.products.filter((p: any) => p.isFeatured).length;
          setFeaturedCount(count);
        }
      })
      .catch((err) => console.error("Failed to load products for featured count:", err));
  }, [productId]);

  /* ── Load existing product data on mount ── */
  useEffect(() => {
    if (!productId) return;

    const loadProduct = async () => {
      setLoadingProduct(true);
      try {
        const res = await fetch(`/api/products?id=${encodeURIComponent(productId)}`);
        const data = await res.json();
        if (data.success && data.product) {
          const p = data.product;
          setName(p.name || "");
          setDisplayName(p.displayName || "");
          setOfferLabel(p.offerLabel || "");
          setOfferBadge(p.offerBadge || "");
          setCollectionTagsText(Array.isArray(p.collectionTags) ? p.collectionTags.join(", ") : "");
          setSlug(p.slug || "");
          setCategory(p.category || "Daily Essentials");
          setDescription(p.description || "");
          setNameTa(p.nameTa || "");
          setDescriptionTa(p.descriptionTa || "");
          setStock(String(p.stock !== undefined && p.stock !== null ? p.stock : 0));
          setHsnCode(p.hsnCode || "");
          setUsageDurationDays(p.usageDurationDays ? String(p.usageDurationDays) : "");
          setStatus(p.status === "Archived" ? "Archived" : p.status === "Unpublished" ? "Unpublished" : "Published");
          setIsFeatured(Boolean(p.isFeatured));
          setIsGiftIdea(Boolean(p.isGiftIdea));
          setSalesCountMode(p.salesCountMode === "manual" ? "manual" : "website");
          setManualSalesCount(String(p.manualSalesCount !== undefined ? p.manualSalesCount : "0"));

          // Variants
          if (p.variants && p.variants.length > 0) {
            setVariants(
              p.variants.map((v: any) => ({
                size: v.size || "",
                price: String(v.price || ""),
                mrp: String(v.mrp || ""),
                sku: v.sku || "",
              }))
            );
          } else {
            setVariants([
              {
                size: p.weight || "Standard",
                price: String(p.price || ""),
                mrp: String(p.mrp || p.originalPrice || ""),
                sku: "",
              },
            ]);
          }

          // Key points
          if (p.benefits && p.benefits.length > 0) {
            setKeyPoints([...p.benefits]);
          } else {
            setKeyPoints([""]);
          }

          // Images
          if (p.images && p.images.length > 0) {
            setImages(p.images.map((url: string) => ({ url })));
          } else if (p.image) {
            setImages([{ url: p.image }]);
          }

          if (p.metaTitle) {
            setMetaTitle(p.metaTitle);
            setIsMetaTitleCustom(true);
          } else {
            setMetaTitle(p.name || "");
          }

          if (p.metaDescription) {
            setMetaDesc(p.metaDescription);
            setIsMetaDescCustom(true);
          } else {
            setMetaDesc(p.description || "");
          }
        } else {
          setErrorMessage("Product not found in database.");
        }
      } catch (err: any) {
        console.error("Failed to load product:", err);
        setErrorMessage("Failed to load product from server.");
      } finally {
        setLoadingProduct(false);
      }
    };

    loadProduct();
  }, [productId]);

  /* ── Unsaved-changes tracking: compare the form to what was last loaded/saved ── */
  const snapshot = useMemo(
    () =>
      JSON.stringify({
        name, displayName, offerLabel, offerBadge, collectionTagsText, slug, category, description, nameTa, descriptionTa, stock,
        hsnCode, usageDurationDays, status, isFeatured, isGiftIdea, salesCountMode, manualSalesCount, variants, keyPoints,
        metaTitle, metaDesc, images: images.map((i) => i.url),
      }),
    [
      name, displayName, offerLabel, offerBadge, collectionTagsText, slug, category, description, nameTa, descriptionTa, stock,
      hsnCode, usageDurationDays, status, isFeatured, isGiftIdea, salesCountMode, manualSalesCount, variants, keyPoints,
      metaTitle, metaDesc, images,
    ]
  );
  const [baseline, setBaseline] = useState<string | null>(null);
  useEffect(() => {
    if (!loadingProduct && baseline === null) setBaseline(snapshot);
  }, [loadingProduct, baseline, snapshot]);
  const dirty = baseline !== null && snapshot !== baseline;
  const { guardDialog } = useUnsavedChangesGuard(dirty);

  /* ── Name change ── */
  const handleNameChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value;
    setName(val);
    const newSlug = val
      .toLowerCase()
      .trim()
      .replace(/[^\w\s-]/g, "")
      .replace(/[\s_-]+/g, "-")
      .replace(/^-+|-+$/g, "");
    setSlug(newSlug);
    if (!isMetaTitleCustom) {
      setMetaTitle(val);
    }
  };

  /* ── Variant handlers ── */
  const updateVariant = useCallback(
    (idx: number, key: keyof VariantFormItem, val: string) => {
      setVariants((prev) =>
        prev.map((v, i) => (i === idx ? { ...v, [key]: val } : v))
      );
    },
    []
  );

  const addVariant = () => {
    setVariants((prev) => [...prev, { size: "", price: "", mrp: "", sku: "" }]);
  };

  const removeVariant = (idx: number) => {
    setVariants((prev) => prev.filter((_, i) => i !== idx));
  };

  /* ── Key Points handlers ── */
  const addKeyPoint = () => {
    setKeyPoints((prev) => [...prev, ""]);
  };

  const updateKeyPoint = (idx: number, val: string) => {
    setKeyPoints((prev) => prev.map((p, i) => (i === idx ? val : p)));
  };

  const removeKeyPoint = (idx: number) => {
    setKeyPoints((prev) => prev.filter((_, i) => i !== idx));
  };

  /* ── Image upload to /api/upload ── */
  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (!files.length) return;

    setUploading(true);
    setErrorMessage("");

    try {
      let nextCount = images.length;
      for (const file of files) {
        const previewUrl = URL.createObjectURL(file);
        const targetBucket = nextCount === 0 ? "product-images" : "product-gallery";
        nextCount++;

        // Immediately show preview in UI without any delay!
        setImages((prev) => [...prev, { url: previewUrl, preview: previewUrl }]);

        const formData = new FormData();
        formData.append("file", file);
        formData.append("bucket", targetBucket);

        try {
          const res = await fetch("/api/upload", {
            method: "POST",
            body: formData,
          });

          const data = await res.json();
          if (data.success && data.url) {
            setImages((prev) =>
              prev.map((img) =>
                img.preview === previewUrl ? { url: data.url, preview: previewUrl } : img
              )
            );
          }
        } catch (singleErr) {
          console.error("Upload error for file:", singleErr);
        }
      }
    } catch (err: any) {
      console.error("Overall upload error:", err);
    } finally {
      setUploading(false);
      e.target.value = "";
    }
  };

  const removeImage = (idx: number) => {
    setImages((prev) => prev.filter((_, i) => i !== idx));
  };

  /* ── Save (PUT) to /api/products ── */
  const handleSave = async () => {
    if (uploading || images.some((img) => img.url.startsWith("blob:"))) {
      setErrorMessage("Images are still uploading. Please wait a moment for uploads to complete.");
      return;
    }

    if (!name.trim()) {
      setErrorMessage("Please enter a product name.");
      return;
    }

    const firstVar = variants[0];
    const effectivePrice = Number(firstVar?.price);
    const effectiveMrp = Number(firstVar?.mrp) || effectivePrice;
    const effectiveWeight = firstVar?.size?.trim() || "Standard";

    if (!effectivePrice || effectivePrice <= 0) {
      setErrorMessage("Please enter a valid price for the pack size / variant.");
      return;
    }
    if (!category) {
      setErrorMessage("Please select a category.");
      return;
    }

    const stockNum = Number(stock);
    if (stock.trim() === "" || !Number.isInteger(stockNum) || stockNum < 0) {
      setErrorMessage("Stock must be a whole number of 0 or more.");
      return;
    }

    const savedSnapshot = snapshot;
    setSaveState({ kind: "saving" });
    setErrorMessage("");

    try {
      const cleanVariants = variants
        .filter((v) => v.size.trim() || v.price)
        .map((v) => ({
          size: v.size.trim() || effectiveWeight,
          price: Number(v.price) || effectivePrice,
          mrp: Number(v.mrp) || effectiveMrp,
          sku: v.sku.trim(),
        }));

      const cleanKeyPoints = keyPoints.map((k) => k.trim()).filter(Boolean);

      const payload = {
        id: productId,
        name: name.trim(),
        nameTa: nameTa.trim(),
        descriptionTa: descriptionTa.trim(),
        displayName: displayName.trim() || undefined,
        offerLabel: offerLabel.trim() || undefined,
        offerBadge: offerBadge.trim() || undefined,
        collectionTags: collectionTagsText
          .split(",")
          .map((t) => t.trim())
          .filter(Boolean),
        slug: slug.trim() || name.toLowerCase().replace(/[^a-z0-9]+/g, "-"),
        category,
        description: description.trim(),
        mrp: Number(firstVar?.mrp) > 0 ? Number(firstVar.mrp) : undefined,
        price: effectivePrice,
        weight: effectiveWeight,
        stock: stockNum,
        // Archived products keep their archive state; it only changes via Archive/Restore
        ...(status === "Archived" ? {} : { status }),
        isFeatured: Boolean(isFeatured),
        isGiftIdea: Boolean(isGiftIdea),
        salesCountMode,
        manualSalesCount: Math.max(0, parseInt(manualSalesCount, 10) || 0),
        variants: cleanVariants.length > 0 ? cleanVariants : [{ size: effectiveWeight, price: effectivePrice, mrp: effectiveMrp }],
        benefits: cleanKeyPoints,
        hsnCode: hsnCode.trim(),
        usageDurationDays: usageDurationDays.trim() ? Number(usageDurationDays) : 0,
        images: images.map((img) => img.url),
        image: images[0]?.url || "",
        metaTitle: metaTitle.trim() || name.trim(),
        metaDescription: metaDesc.trim() || description.trim(),
      };

      const res = await fetch("/api/products", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const data = await res.json();

      if (!res.ok || !data.success) {
        throw new Error(data.error || "Failed to update product in database");
      }

      // Stay on the page: the bar shows when the server confirmed the save
      if (data.product && typeof data.product.stock === "number") {
        const confirmedStock = String(data.product.stock);
        setStock(confirmedStock);
        setBaseline(savedSnapshot.replace(/"stock":"[^"]*"/, `"stock":${JSON.stringify(confirmedStock)}`));
      } else {
        setBaseline(savedSnapshot);
      }
      setSaveState({ kind: "saved", at: new Date() });
    } catch (err: any) {
      const message = err?.message || "An error occurred while saving.";
      setSaveState({ kind: "error", message });
    }
  };

  if (loadingProduct) {
    return (
      <AdminShell title="Edit Product">
        <div className="max-w-4xl mx-auto p-16 text-center text-stone-500 flex flex-col items-center justify-center gap-3">
          <Loader2 className="w-8 h-8 animate-spin text-[#0284C7]" />
          <p className="font-semibold text-stone-700">Loading product details from database...</p>
        </div>
      </AdminShell>
    );
  }

  return (
    <AdminShell title={`Edit Product: ${name}`}>
      {guardDialog}
      <div className="max-w-4xl mx-auto space-y-6 pb-6">
        {/* ── Top Header Bar ── */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Link
              href="/admin/products"
              aria-label="Back to products"
              className="p-2.5 rounded-xl border border-stone-200 hover:bg-stone-100 text-stone-500 transition-colors"
            >
              <ArrowLeft className="w-4 h-4" />
            </Link>
            <div>
              <h1 className="text-xl font-bold text-[#0F2942]">Edit Product</h1>
              <p className="text-xs text-stone-500">
                ID: <span className="font-mono text-stone-700">{productId}</span> · All updates save directly to the catalogue.
              </p>
            </div>
          </div>
          <a
            href="#ai-studio"
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0F2942] hover:bg-[#0284C7] text-[#E8D399] hover:text-white text-xs font-bold transition-colors"
          >
            <span>AI image studio ↓</span>
          </a>
        </div>

        {status === "Archived" && (
          <div role="status" className="p-4 rounded-xl bg-stone-100 border border-stone-300 text-stone-700 text-sm flex items-center gap-2">
            <Archive className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>
              This product is archived: it is hidden from the shop, search and checkout. You can still edit it;
              restore it from the product list to make it available again.
            </span>
          </div>
        )}

        {/* Error Alert */}
        {errorMessage && (
          <div role="alert" className="p-4 rounded-xl bg-red-50 border border-red-200 text-red-700 text-sm flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 text-red-500" />
            <span>{errorMessage}</span>
          </div>
        )}

        {/* ── Card 1: Basic Information + Stock ── */}
        <div className="bg-white rounded-2xl border border-stone-200/80 shadow-xs p-6 space-y-4">
          <h2 className="font-bold text-[#0F2942] text-base pb-3 border-b border-stone-100 flex items-center justify-between">
            <span>Basic Information</span>
            <span className="text-xs font-normal text-[#736C66]">Core details &amp; inventory</span>
          </h2>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Field label="Product Name" required>
              <input
                value={name}
                onChange={handleNameChange}
                placeholder="e.g. Dual Tooth Comb"
                className={inputCls}
              />
            </Field>

            <Field label="Storefront Display Name Override (Optional)">
              <input
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="e.g. NEEM WOOD COMB"
                className={inputCls}
              />
            </Field>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <Field label="Offer Label (Optional)">
              <input
                value={offerLabel}
                onChange={(e) => setOfferLabel(e.target.value)}
                placeholder="e.g. 60% INTRODUCTORY OFFER @ just Rs 99"
                className={inputCls}
              />
            </Field>
            <Field label="Offer Pill Badge (Optional)">
              <input
                value={offerBadge}
                onChange={(e) => setOfferBadge(e.target.value)}
                placeholder="e.g. 60% INTRODUCTORY OFFER"
                className={inputCls}
              />
            </Field>
            <Field label="Collection Tags (comma separated)">
              <input
                value={collectionTagsText}
                onChange={(e) => setCollectionTagsText(e.target.value)}
                placeholder="daily-eco-essentials"
                className={inputCls}
              />
            </Field>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Field label="Slug (View Only)">
              <div className="relative">
                <input
                  value={slug}
                  readOnly
                  disabled
                  tabIndex={-1}
                  placeholder="dual-tooth-comb"
                  className={inputCls + " font-mono text-xs pl-9 bg-stone-100 text-stone-500 cursor-not-allowed select-none border-stone-200 focus:ring-0 focus:border-stone-200 focus:bg-stone-100"}
                />
                <Lock className="w-4 h-4 text-[#736C66] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              </div>
            </Field>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <Field label="Category" required>
              <select
                aria-label="Category"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className={inputCls}
              >
                {categoriesList.length > 0 ? (
                  flattenCategoryTree(categoriesList).map((c) => (
                    <option key={c.id} value={c.name}>
                      {c.depth === 1 ? `  ↳ ${c.label}` : c.label}
                    </option>
                  ))
                ) : (
                  <option value={category}>{category}</option>
                )}
              </select>
            </Field>

            <Field label="Stock Quantity" required>
              <input
                type="number"
                min={0}
                step={1}
                value={stock}
                onChange={(e) => setStock(e.target.value)}
                placeholder="0"
                className={inputCls}
              />
              <p className="mt-1 text-[11px] text-stone-500">
                A change here is recorded in the{" "}
                <Link href="/admin/inventory" className="underline hover:text-[#0284C7]">
                  inventory history
                </Link>{" "}
                as a manual adjustment.
              </p>
            </Field>

            {/* HSN Code (Optional) */}
            <Field label="HSN Code (Optional)">
              <input
                type="text"
                value={hsnCode}
                onChange={(e) => setHsnCode(e.target.value)}
                placeholder="e.g. 04059020"
                className={inputCls}
              />
            </Field>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Field label="Resale / Usage Cycle in Days (e.g. 90 for 3 months)">
              <input
                type="number"
                min={0}
                value={usageDurationDays}
                onChange={(e) => setUsageDurationDays(e.target.value)}
                placeholder="e.g. 180 for a comb replacement cycle (0 if not needed)"
                className={inputCls}
              />
            </Field>
          </div>

          <Field label="Description">
            <textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              rows={4}
              placeholder="Describe your organic product..."
              className={inputCls + " resize-none"}
            />
          </Field>

          <div className="rounded-xl border border-stone-200 bg-stone-50/40 p-4 space-y-4">
            <p className="text-xs text-stone-600">
              Optional. Shown to shoppers who choose Tamil. Leave blank to show the English text.
            </p>
            <div>
              <label htmlFor="product-name-ta" className="block text-xs font-semibold text-stone-700 mb-1.5">
                Tamil name
              </label>
              <input
                id="product-name-ta"
                type="text"
                lang="ta"
                value={nameTa}
                onChange={(e) => setNameTa(e.target.value)}
                placeholder="Product name in Tamil (optional)"
                className={inputCls}
              />
            </div>
            <div>
              <label htmlFor="product-description-ta" className="block text-xs font-semibold text-stone-700 mb-1.5">
                Tamil description
              </label>
              <textarea
                id="product-description-ta"
                lang="ta"
                value={descriptionTa}
                onChange={(e) => setDescriptionTa(e.target.value)}
                rows={4}
                placeholder="Product description in Tamil (optional)"
                className={inputCls + " resize-none"}
              />
            </div>
          </div>
        </div>

        {/* ── Card 2: Product Images ── */}
        <div className="bg-white rounded-2xl border border-stone-200/80 shadow-xs p-6 space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-stone-100">
            <h2 className="font-bold text-[#0F2942] text-base">
              Product Images
            </h2>
            {uploading && (
              <span className="text-xs text-[#0284C7] flex items-center gap-1 font-medium">
                <Loader2 className="w-3.5 h-3.5 animate-spin" /> Uploading image...
              </span>
            )}
          </div>

          {images.length > 0 && (
            <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-5 gap-3">
              {images.map((img, i) => (
                <div key={i} className="relative aspect-[4/3] rounded-xl overflow-hidden border border-stone-200 group bg-stone-50">
                  <img
                    src={img.preview || img.url}
                    alt={`Product image ${i + 1}`}
                    className="object-cover w-full h-full"
                  />
                  <button
                    type="button"
                    onClick={() => removeImage(i)}
                    aria-label={`Remove image ${i + 1}`}
                    className="absolute top-1.5 right-1.5 w-6 h-6 rounded-full bg-red-500 text-white flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity shadow"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                  {i === 0 ? (
                    <span className="absolute bottom-1.5 left-1.5 text-[9px] bg-[#0284C7] text-white px-2 py-0.5 rounded font-bold shadow">
                      Main
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setImages((prev) => {
                          const item = prev[i];
                          const remaining = prev.filter((_, idx) => idx !== i);
                          return [item, ...remaining];
                        });
                      }}
                      className="absolute bottom-1.5 left-1.5 text-[9px] bg-stone-900/80 hover:bg-[#0284C7] text-white px-1.5 py-0.5 rounded font-semibold opacity-0 group-hover:opacity-100 transition-opacity shadow cursor-pointer"
                    >
                      Set Main
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}

          <label className="border-2 border-dashed border-stone-200 rounded-xl p-6 flex flex-col items-center justify-center gap-2 hover:border-[#0284C7] hover:bg-[#E0F2FE]/20 transition-all cursor-pointer">
            <div className="w-10 h-10 rounded-full bg-[#E0F2FE] text-[#0284C7] flex items-center justify-center">
              <Upload className="w-5 h-5" />
            </div>
            <p className="text-sm font-semibold text-stone-700">
              Click to upload or replace product photos
            </p>
            <p className="text-xs text-[#736C66]">
              Recommended: 4:3 Studio Ratio (1000×750) · PNG, JPG, WebP
            </p>
            <input
              type="file"
              accept="image/*"
              multiple
              className="hidden"
              onChange={handleImageUpload}
            />
          </label>

          {/* Integrated AI Studio directly inside Edit Product */}
          <ProductAiStudioPanel
            productId={productId}
            productName={displayName || name}
            categoryName={category}
            currentImages={images}
            onApproveImage={(url) => {
              // Approved AI images join the end of the gallery; an original photo stays the main image
              setImages((prev) => (prev.some((img) => img.url === url) ? prev : [...prev, { url }]));
            }}
          />
        </div>

        {/* ── Card 3: Variant / Pack Sizes & Pricing ── */}
        <div className="bg-white rounded-2xl border border-stone-200/80 shadow-xs p-6 space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-stone-100">
            <div>
              <h2 className="font-bold text-[#0F2942] text-base">
                Variant / Pack Sizes &amp; Pricing
              </h2>
              <p className="text-xs text-stone-500 mt-0.5">
                Manage pack sizes (e.g. 300ml, 500ml, 1 Ltr) and their respective selling prices.
              </p>
            </div>
            <button
              type="button"
              onClick={addVariant}
              className="inline-flex items-center gap-1.5 text-xs text-[#0284C7] font-semibold bg-[#E0F2FE] px-3.5 py-2 rounded-xl hover:bg-[#d8edd6] transition shadow-2xs"
            >
              <Plus className="w-3.5 h-3.5" /> Add Another Pack Size
            </button>
          </div>

          <div className="space-y-3">
            {variants.map((v, i) => (
              <div
                key={i}
                className="p-4 rounded-xl border border-stone-200/90 bg-stone-50/50 space-y-3"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-[#0284C7]">
                    {i === 0 ? "Default Pack Size (Displayed in Storefront)" : `Variant Pack #${i + 1}`}
                  </span>
                  {variants.length > 1 && (
                    <button
                      type="button"
                      onClick={() => removeVariant(i)}
                      className="text-[#736C66] hover:text-red-500 p-1 rounded-lg transition"
                      title="Remove Pack Size"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                  <div className="sm:col-span-2">
                    <label className="block text-[11px] font-semibold text-stone-600 mb-1">
                      Pack Size / Weight <span className="text-red-500">*</span>
                    </label>
                    <input
                      value={v.size}
                      onChange={(e) => updateVariant(i, "size", e.target.value)}
                      placeholder="e.g. 300ml, 500ml, 1 Ltr, 250g"
                      className={inputCls}
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-stone-600 mb-1">
                      Selling Price (₹) <span className="text-red-500">*</span>
                    </label>
                    <div className="relative">
                      <span className="absolute left-3 top-1/2 -translate-y-1/2 text-[#736C66] text-xs font-semibold">
                        ₹
                      </span>
                      <input
                        type="number"
                        value={v.price}
                        onChange={(e) => updateVariant(i, "price", e.target.value)}
                        placeholder="180"
                        className={inputCls + " pl-7 font-semibold"}
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-stone-600 mb-1">
                      MRP (₹) <span className="text-[#736C66] font-normal">(Optional)</span>
                    </label>
                    <div className="relative">
                      <span className="absolute left-3 top-1/2 -translate-y-1/2 text-[#736C66] text-xs font-semibold">
                        ₹
                      </span>
                      <input
                        type="number"
                        value={v.mrp}
                        onChange={(e) => updateVariant(i, "mrp", e.target.value)}
                        placeholder="210"
                        className={inputCls + " pl-7"}
                      />
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>

          <div className="pt-2 flex items-center justify-between">
            <button
              type="button"
              onClick={addVariant}
              className="inline-flex items-center gap-1.5 text-xs text-[#0284C7] font-semibold bg-[#E0F2FE] hover:bg-[#d8edd6] px-4 py-2 rounded-xl transition shadow-2xs border border-[#0284C7]/20"
            >
              <Plus className="w-3.5 h-3.5" /> Add Another Pack Size / Variant
            </button>
            <span className="text-[11px] text-[#736C66]">
              {variants.length} pack size{variants.length > 1 ? "s" : ""} configured (Unlimited)
            </span>
          </div>
        </div>

        {/* ── Card: Key Highlights & Benefits (Key Points) ── */}
        <div className="bg-white rounded-2xl border border-stone-200/80 shadow-xs p-6 space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-stone-100">
            <div>
              <h2 className="font-bold text-[#0F2942] text-base">
                Key Highlights &amp; Benefits (Key Points)
              </h2>
              <p className="text-xs text-stone-500 mt-0.5">
                Bullet points shown on the customer view page. Only what you enter here will appear.
              </p>
            </div>
            <button
              type="button"
              onClick={addKeyPoint}
              className="inline-flex items-center gap-1.5 text-xs text-[#0284C7] font-semibold bg-[#E0F2FE] px-3.5 py-1.5 rounded-xl hover:bg-[#d8edd6] transition"
            >
              <Plus className="w-3.5 h-3.5" /> Add Point
            </button>
          </div>

          <div className="space-y-2.5">
            {keyPoints.map((point, i) => (
              <div key={i} className="flex items-center gap-2">
                <span className="text-xs font-bold text-[#736C66] w-5 text-right">{i + 1}.</span>
                <input
                  value={point}
                  onChange={(e) => updateKeyPoint(i, e.target.value)}
                  placeholder="e.g. Made of Pure Neem wood"
                  className={inputCls + " flex-1"}
                />
                {keyPoints.length > 1 && (
                  <button
                    type="button"
                    onClick={() => removeKeyPoint(i)}
                    className="p-2 rounded-xl text-[#736C66] hover:text-red-500 hover:bg-red-50 transition"
                    title="Remove Point"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>
            ))}
          </div>

          <div className="pt-2 flex items-center justify-between">
            <button
              type="button"
              onClick={addVariant}
              className="inline-flex items-center gap-1.5 text-xs text-[#0284C7] font-semibold bg-[#E0F2FE] hover:bg-[#d8edd6] px-4 py-2 rounded-xl transition shadow-2xs border border-[#0284C7]/20"
            >
              <Plus className="w-3.5 h-3.5" /> Add Another Pack Size / Variant
            </button>
            <span className="text-[11px] text-[#736C66]">
              {variants.length} pack size{variants.length > 1 ? "s" : ""} configured (Unlimited)
            </span>
          </div>
        </div>

        {/* ── Featured & Social Proof Settings Card ── */}
        <div className="bg-white rounded-2xl border border-stone-200/80 shadow-xs p-6 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-amber-50 text-amber-500 border border-amber-200 flex items-center justify-center shrink-0 mt-0.5">
                <Star className={`w-5 h-5 ${isFeatured ? "fill-amber-400" : ""}`} />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="font-bold text-[#0F2942] text-base">
                    Feature on Homepage (Customer Favorites)
                  </h2>
                  <span className="text-xs px-2.5 py-0.5 rounded-full font-semibold bg-amber-100 text-amber-800">
                    {featuredCount}/5 Selected
                  </span>
                </div>
                <p className="text-xs text-stone-500 mt-0.5">
                  Showcase this item in the &quot;Customer Favorites&quot; section on the homepage. Maximum 5 products allowed.
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                if (!isFeatured && featuredCount >= 5) {
                  setFeaturedNotice("All 5 featured slots are in use. Un-feature another product first.");
                  return;
                }
                setFeaturedNotice("");
                const nextVal = !isFeatured;
                setIsFeatured(nextVal);
                setFeaturedCount((prev) => (nextVal ? prev + 1 : Math.max(0, prev - 1)));
              }}
              className={`px-4 py-2.5 rounded-xl text-xs font-bold transition-all flex items-center gap-2 shrink-0 cursor-pointer ${
                isFeatured
                  ? "bg-amber-500 text-white shadow-md hover:bg-amber-600"
                  : "bg-stone-100 text-stone-600 hover:bg-stone-200"
              }`}
            >
              <Star className={`w-4 h-4 ${isFeatured ? "fill-white" : ""}`} />
              {isFeatured ? "Featured Active (Included)" : "Not Featured"}
            </button>
          </div>

          {featuredNotice && (
            <p role="alert" className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg p-2.5 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 text-red-600" />
              {featuredNotice}
            </p>
          )}
          {featuredCount >= 5 && !isFeatured && (
            <p className="text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-lg p-2.5 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 text-amber-600" />
              All 5 featured product slots are currently filled. If you want to feature this product, un-feature another product first.
            </p>
          )}

          {/* ── Gift idea tag ── */}
          <div className="pt-4 border-t border-stone-100">
            <label htmlFor="product-gift-idea" className="flex items-start gap-3 cursor-pointer min-h-[44px]">
              <input
                id="product-gift-idea"
                type="checkbox"
                checked={isGiftIdea}
                onChange={(e) => setIsGiftIdea(e.target.checked)}
                className="w-5 h-5 mt-0.5 rounded border-stone-300 accent-[#0284C7] cursor-pointer shrink-0"
              />
              <span>
                <span className="block text-sm font-bold text-[#0F2942]">Show as a gift idea</span>
                <span className="block text-xs text-stone-600 mt-0.5">
                  Adds a &quot;Gift idea&quot; badge on the product card and page, and lists it under the &quot;Gift ideas&quot; filter in the shop.
                </span>
              </span>
            </label>
          </div>

          {/* ── Social Proof / Buyers Count Mode (Website vs Manual) ── */}
          <div className="pt-4 border-t border-stone-100 space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <label className="text-xs font-bold text-stone-800 uppercase tracking-wider flex items-center gap-1.5">
                  <span>🔥 Buyers Count Display (Social Proof)</span>
                </label>
                <p className="text-xs text-stone-500 mt-0.5">
                  Configure how the &quot;X Bought This Week&quot; badge is calculated for this product on the Homepage.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
              {/* Option 1: Website (Automatic) */}
              <label
                className={`relative flex items-start gap-3 p-3.5 rounded-xl border-2 cursor-pointer transition-all ${
                  salesCountMode === "website"
                    ? "border-[#0284C7] bg-[#0284C7]/5"
                    : "border-stone-200 hover:border-stone-300 bg-white"
                }`}
              >
                <input
                  type="radio"
                  name="salesCountMode"
                  value="website"
                  checked={salesCountMode === "website"}
                  onChange={() => setSalesCountMode("website")}
                  className="mt-0.5 text-[#0284C7] focus:ring-[#0284C7]"
                />
                <div>
                  <div className="text-xs font-bold text-[#0F2942] flex items-center gap-1.5">
                    <span>🌐 Website (Automatic)</span>
                    <span className="text-[10px] px-1.5 py-0.5 rounded bg-stone-200 text-stone-700 font-semibold">Real Orders</span>
                  </div>
                  <p className="text-[11px] text-stone-600 mt-0.5 leading-snug">
                    Counts real purchases from website orders placed in the last 7 days (cancelled orders excluded).
                  </p>
                </div>
              </label>

              {/* Option 2: Manual */}
              <label
                className={`relative flex items-start gap-3 p-3.5 rounded-xl border-2 cursor-pointer transition-all ${
                  salesCountMode === "manual"
                    ? "border-[#0284C7] bg-[#0284C7]/5"
                    : "border-stone-200 hover:border-stone-300 bg-white"
                }`}
              >
                <input
                  type="radio"
                  name="salesCountMode"
                  value="manual"
                  checked={salesCountMode === "manual"}
                  onChange={() => setSalesCountMode("manual")}
                  className="mt-0.5 text-[#0284C7] focus:ring-[#0284C7]"
                />
                <div>
                  <div className="text-xs font-bold text-[#0F2942] flex items-center gap-1.5">
                    <span>✍️ Manual Override</span>
                    <span className="text-[10px] px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 font-semibold">Custom Count</span>
                  </div>
                  <p className="text-[11px] text-stone-600 mt-0.5 leading-snug">
                    Type a custom number of buyers to display on the homepage (e.g. 50).
                  </p>
                </div>
              </label>
            </div>

            {/* Manual count input if manual mode is selected */}
            {salesCountMode === "manual" ? (
              <div className="p-3.5 bg-amber-50/70 border border-amber-200/80 rounded-xl space-y-2 mt-2">
                <label className="block text-xs font-bold text-[#8a4b08]">
                  Manual Buyers Count (e.g. 50):
                </label>
                <div className="flex flex-col sm:flex-row sm:items-center gap-3">
                  <input
                    type="number"
                    min="0"
                    value={manualSalesCount}
                    onChange={(e) => setManualSalesCount(e.target.value)}
                    placeholder="e.g. 50"
                    className="w-40 px-3.5 py-2 text-sm font-semibold rounded-lg border border-amber-300 bg-white text-[#0F2942] focus:outline-none focus:ring-2 focus:ring-amber-500/30"
                  />
                  <span className="text-xs text-amber-900 font-medium">
                    Preview on Homepage: <strong className="font-bold underline">🔥 {Number(manualSalesCount) || 0}+ Bought This Week</strong>
                  </span>
                </div>
              </div>
            ) : (
              <div className="p-2.5 bg-stone-50 border border-stone-200 rounded-lg text-[11px] text-stone-600">
                💡 <strong>Website Mode Active:</strong> Whenever customers buy this product online, the live order count will be automatically displayed on the Homepage Customer Favorites card.
              </div>
            )}
          </div>
        </div>

        {/* ── Card 4: SEO Settings ── */}
        <div className="bg-white rounded-2xl border border-stone-200/80 shadow-xs p-6 space-y-4">
          <h2 className="font-bold text-[#0F2942] text-base pb-3 border-b border-stone-100">
            SEO Settings
          </h2>
          <div className="space-y-4">
            <Field label="Meta Title">
              <input
                value={metaTitle}
                onChange={(e) => {
                  setIsMetaTitleCustom(true);
                  setMetaTitle(e.target.value);
                }}
                placeholder="SEO page title"
                className={inputCls}
              />
            </Field>
            <Field label="Meta Description">
              <textarea
                value={metaDesc}
                onChange={(e) => {
                  setIsMetaDescCustom(true);
                  setMetaDesc(e.target.value);
                }}
                rows={2}
                placeholder="Brief SEO description..."
                className={inputCls + " resize-none"}
              />
            </Field>
            <p className="text-xs text-[#736C66]">
              Live URL:{" "}
              <span className="font-mono text-[#0284C7]">
                /product/{slug || "your-product-slug"}
              </span>
            </p>
          </div>
        </div>

        <SaveBar
          state={saveState}
          dirty={dirty}
          onSave={handleSave}
          saveLabel={"Save changes"}
          cancelHref="/admin/products"
          disabled={uploading}
          leftSlot={
            status === "Archived" ? (
              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold bg-stone-200 text-stone-700">
                <Archive className="w-3.5 h-3.5" aria-hidden="true" /> Archived: restore it from the product list
              </span>
            ) : (
                  <div className="flex items-center gap-3">
                    <span className="text-xs font-bold text-stone-700 uppercase tracking-wider shrink-0" id="product-status-label">
                      Status:
                    </span>
                    <div className="flex bg-stone-100 p-1 rounded-xl" role="group" aria-labelledby="product-status-label">
                      <button
                        type="button"
                        onClick={() => setStatus("Published")}
                        aria-pressed={status === "Published"}
                        className={`min-h-[36px] flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-bold transition-all ${
                          status === "Published"
                            ? "bg-[#0284C7] text-white shadow-xs"
                            : "text-stone-600 hover:text-stone-900"
                        }`}
                      >
                        <Globe className="w-3.5 h-3.5" />
                        Published
                      </button>
                      <button
                        type="button"
                        onClick={() => setStatus("Unpublished")}
                        aria-pressed={status === "Unpublished"}
                        className={`min-h-[36px] flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-bold transition-all ${
                          status === "Unpublished"
                            ? "bg-amber-600 text-white shadow-xs"
                            : "text-stone-600 hover:text-stone-900"
                        }`}
                      >
                        <EyeOff className="w-3.5 h-3.5" />
                        Unpublished
                      </button>
                    </div>
                    <span className="text-xs text-stone-500 hidden lg:inline">
                      {status === "Published" ? "Visible in the shop" : "Hidden from the shop"}
                    </span>
                  </div>
            )
          }
        />
      </div>
    </AdminShell>
  );
}
