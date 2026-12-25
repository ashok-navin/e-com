"use client";

import React, { useState, useEffect, useMemo } from "react";
import Link from "next/link";
import Image from "next/image";
import { AdminShell } from "@/components/admin/AdminShell";
import {
  Sparkles,
  Save,
  Upload,
  Plus,
  Trash2,
  CheckCircle,
  Eye,
  Package,
  Layers,
  Leaf,
  AlertCircle,
  Loader2,
} from "lucide-react";
import type { SpotlightProductData, SpotlightFeature, SpotlightVariant } from "@/lib/spotlight-store";
import { Product } from "@/types";
import { AdminToast, useAdminToast } from "../products/_components/AdminToast";

/** Same rule as the server (spotlight-store variantsFromProduct): prices always come from the product. */
function productPrices(prod: Product | null | undefined): SpotlightVariant[] {
  if (!prod) return [];
  if (prod.variants && prod.variants.length > 0) {
    return prod.variants
      .map((v, i) => ({
        size: v.size || prod.weight || `Option ${i + 1}`,
        price: Number(v.price ?? prod.price) || 0,
        mrp: v.mrp && Number(v.mrp) > Number(v.price ?? prod.price) ? Number(v.mrp) : undefined,
      }))
      .filter((v) => v.price > 0);
  }
  return Number(prod.price) > 0
    ? [{ size: prod.weight || "Standard", price: Number(prod.price), mrp: prod.mrp && prod.mrp > prod.price ? prod.mrp : undefined }]
    : [];
}

export default function AdminSpotlightPage() {
  const [loading, setLoading] = useState<boolean>(true);
  const [saving, setSaving] = useState<boolean>(false);
  const [savedAt, setSavedAt] = useState<Date | null>(null);
  const [uploadingImage, setUploadingImage] = useState<boolean>(false);
  const [loadError, setLoadError] = useState("");
  const { toast, show: notify, dismiss } = useAdminToast();

  // Published products the spotlight can be linked to
  const [products, setProducts] = useState<Product[]>([]);

  // Spotlight form state
  const [formData, setFormData] = useState<SpotlightProductData>({
    enabled: true,
    productId: null,
    badge: "OUR SIGNATURE PRODUCT",
    title: "SIGNATURE MAGIC BOX",
    description:
      "Handcrafted multi-layer surprise magic box with custom photos, mini chocolates, and warm fairy lights.",
    image: "/images/buddy/prod-magic-box.png",
    rating: 0,
    reviewCount: 0,
    features: [
      { title: "Made with Love", icon: "leaf" },
      { title: "Deep Combing", icon: "heart" },
      { title: "Use with Coconut Oil", icon: "drop" },
    ],
    variants: [],
    trustBadges: {
      securePackagingText: "Secure Packaging",
      freshDeliveryText: "Fresh delivery",
    },
  });

  // Fetch initial data
  useEffect(() => {
    async function loadData() {
      try {
        const [spotlightRes, productsRes] = await Promise.all([
          fetch("/api/spotlight"),
          fetch("/api/products?status=published"),
        ]);

        const sJson = await spotlightRes.json().catch(() => ({}));
        if (spotlightRes.ok && sJson.success && sJson.data) {
          setFormData(sJson.data);
        } else {
          setLoadError(sJson.error || "Could not load the spotlight settings.");
        }

        if (productsRes.ok) {
          const pJson = await productsRes.json();
          if (pJson.products) {
            setProducts(pJson.products);
          }
        }
      } catch (err) {
        console.error("Failed to load spotlight config:", err);
        setLoadError("Could not load the spotlight settings. Check your connection and reload.");
      } finally {
        setLoading(false);
      }
    }
    loadData();
  }, []);

  const linkedProduct = useMemo(
    () => products.find((p) => p.id === formData.productId) || null,
    [products, formData.productId]
  );
  const linkMissing = Boolean(formData.productId) && !loading && !linkedProduct;
  const prices = productPrices(linkedProduct);

  // Link a product: title, image and description default from the product but stay editable
  const handleLinkProduct = (productId: string) => {
    const prod = products.find((p) => p.id === productId);
    setSavedAt(null);
    if (!prod) {
      setFormData((prev) => ({ ...prev, productId: null }));
      return;
    }
    setFormData((prev) => ({
      ...prev,
      productId: prod.id,
      title: prod.displayName || prod.name,
      description: prod.description || prev.description,
      image: prod.image || prev.image,
    }));
  };

  // Image Upload handler
  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    try {
      setUploadingImage(true);
      const data = new FormData();
      data.append("file", file);
      data.append("bucket", "product-images");

      const res = await fetch("/api/upload", {
        method: "POST",
        body: data,
      });

      const json = await res.json();
      if (json.success && json.url) {
        setFormData((prev) => ({ ...prev, image: json.url }));
        notify("Image uploaded. Save to publish it.", "info");
      } else {
        notify(json.error || "Failed to upload image.", "error");
      }
    } catch (err: any) {
      notify("Image upload failed: " + (err?.message || "network error"), "error");
    } finally {
      setUploadingImage(false);
    }
  };

  // Save changes
  const handleSave = async () => {
    try {
      setSaving(true);
      setSavedAt(null);

      // Prices are never sent: the storefront takes them from the linked product
      const payload = {
        enabled: formData.enabled,
        productId: formData.productId || null,
        badge: formData.badge,
        title: formData.title,
        description: formData.description,
        image: formData.image,
        features: formData.features,
        trustBadges: formData.trustBadges,
      };
      const res = await fetch("/api/spotlight", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const json = await res.json();
      if (res.ok && json.success) {
        if (json.data) setFormData(json.data);
        setSavedAt(new Date());
        notify("Spotlight saved. The home page shows it on the next load.");
      } else {
        notify(json.error || "Failed to save the spotlight.", "error");
      }
    } catch (err: any) {
      notify("Could not save: " + (err?.message || "network error"), "error");
    } finally {
      setSaving(false);
    }
  };

  // Feature operations
  const addFeature = () => {
    setFormData((prev) => ({
      ...prev,
      features: [...prev.features, { title: "New Feature", icon: "leaf" }],
    }));
  };

  const removeFeature = (index: number) => {
    setFormData((prev) => ({
      ...prev,
      features: prev.features.filter((_, i) => i !== index),
    }));
  };

  const updateFeature = (index: number, field: keyof SpotlightFeature, value: any) => {
    setFormData((prev) => {
      const next = [...prev.features];
      next[index] = { ...next[index], [field]: value };
      return { ...prev, features: next };
    });
  };

  if (loading) {
    return (
      <AdminShell title="Signature Product Spotlight">
        <div className="flex items-center justify-center min-h-[400px]">
          <div className="w-8 h-8 border-2 border-[#0284C7] border-t-transparent rounded-full animate-spin" />
        </div>
      </AdminShell>
    );
  }

  return (
    <AdminShell title="Signature Product Spotlight">
      <AdminToast toast={toast} onDismiss={dismiss} />
      <div className="max-w-6xl mx-auto space-y-6 pb-12">
        {loadError && (
          <div role="alert" className="p-4 rounded-xl bg-red-50 border border-red-200 text-sm text-red-700">
            {loadError}
          </div>
        )}

        {/* Header Action Bar */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-5 rounded-2xl border border-stone-200/80 shadow-xs">
          <div>
            <div className="flex items-center gap-2">
              <span className="p-2 rounded-xl bg-amber-50 text-[#0284C7] border border-amber-200/60">
                <Sparkles className="w-5 h-5 text-[#0284C7]" />
              </span>
              <div>
                <h1 className="text-xl font-bold text-stone-900 leading-tight">
                  Home Signature Product Spotlight
                </h1>
                <p className="text-xs text-stone-500">
                  Manage the featured spotlight section displayed directly after the Home Banner.
                </p>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <span role="status" aria-live="polite">
              {savedAt && (
                <span className="flex items-center gap-1.5 text-xs font-semibold text-brand-primary bg-brand-primaryLight px-3 py-1.5 rounded-full border border-brand-cream200">
                  <CheckCircle className="w-4 h-4" aria-hidden="true" />
                  Saved ✓ {savedAt.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                </span>
              )}
            </span>

            <button
              onClick={handleSave}
              disabled={saving}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#0284C7] hover:bg-[#0369A1] text-white text-sm font-semibold shadow-md hover:shadow-lg transition-all active:scale-95 cursor-pointer disabled:opacity-60"
            >
              {saving ? <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" /> : <Save className="w-4 h-4" aria-hidden="true" />}
              <span>{saving ? "Saving…" : "Save Changes"}</span>
            </button>
          </div>
        </div>

        {/* Section Visibility & Quick Catalog Switcher */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          
          {/* Module Toggle */}
          <div className="bg-white p-5 rounded-2xl border border-stone-200/80 shadow-xs flex items-center justify-between">
            <div>
              <p className="text-sm font-bold text-stone-800">Display Section on Home Page</p>
              <p className="text-xs text-stone-500">
                {formData.enabled
                  ? "Section is currently LIVE and visible to customers."
                  : "Section is HIDDEN from customers."}
              </p>
            </div>
            <label className="relative inline-flex items-center cursor-pointer">
              <input
                type="checkbox"
                checked={formData.enabled}
                onChange={(e) => setFormData((p) => ({ ...p, enabled: e.target.checked }))}
                aria-label="Show the spotlight section on the home page"
                className="sr-only peer"
              />
              <div className="w-11 h-6 bg-stone-300 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-stone-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-[#0284C7]"></div>
            </label>
          </div>

          {/* Linked catalogue product */}
          <div className="bg-white p-5 rounded-2xl border border-stone-200/80 shadow-xs">
            <label htmlFor="spotlight-product" className="block text-xs font-bold text-stone-700 uppercase tracking-wider mb-1.5 flex items-center gap-1.5">
              <Package className="w-3.5 h-3.5 text-[#0284C7]" aria-hidden="true" />
              <span>Linked product (sold by Add to Cart)</span>
            </label>
            <select
              id="spotlight-product"
              value={formData.productId || ""}
              onChange={(e) => handleLinkProduct(e.target.value)}
              className="w-full min-h-[44px] text-sm px-3 py-2 rounded-xl border border-stone-300 bg-stone-50 text-stone-800 focus:outline-none focus:border-[#0284C7] transition-colors"
            >
              <option value="">No product linked (shows &quot;View in shop&quot;)</option>
              {linkMissing && formData.productId && (
                <option value={formData.productId}>Unavailable product ({formData.productId})</option>
              )}
              {products.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.displayName || p.name} ({p.weight} &bull; ₹{p.price}
                  {typeof p.stock === "number" ? ` • ${p.stock} in stock` : ""})
                </option>
              ))}
            </select>
            {linkMissing ? (
              <p role="alert" className="mt-2 text-xs text-red-700 flex items-start gap-1.5">
                <AlertCircle className="w-3.5 h-3.5 mt-0.5 shrink-0" aria-hidden="true" />
                The linked product is unpublished, archived or deleted. The home page shows &quot;View in shop&quot; instead of
                Add to Cart until you link a published product.
              </p>
            ) : (
              <p className="mt-2 text-[11px] text-stone-500">
                Title, image and description are copied from the product and stay editable. Prices and stock always come
                from the product.
              </p>
            )}
          </div>

        </div>

        {/* Two-Column Editor: Form Controls on Left, Live Preview on Right */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          
          {/* Left Column: Form Details (7 cols) */}
          <div className="lg:col-span-7 space-y-6">
            
            {/* General Information Card */}
            <div className="bg-white p-6 rounded-2xl border border-stone-200/80 shadow-xs space-y-4">
              <h2 className="text-sm font-bold text-stone-800 border-b border-stone-100 pb-2 flex items-center gap-2">
                <Layers className="w-4 h-4 text-[#0284C7]" />
                <span>Product Headline &amp; Story</span>
              </h2>

              <div>
                <label htmlFor="sp-field-1" className="block text-xs font-semibold text-stone-600 mb-1">
                  Eyebrow Badge Label
                </label>
                <input id="sp-field-1"
                  type="text"
                  value={formData.badge}
                  onChange={(e) => setFormData((p) => ({ ...p, badge: e.target.value }))}
                  placeholder="OUR SIGNATURE PRODUCT"
                  className="w-full px-3.5 py-2 text-sm rounded-xl border border-stone-300 focus:outline-none focus:border-[#0284C7]"
                />
              </div>

              <div>
                <label htmlFor="sp-field-2" className="block text-xs font-semibold text-stone-600 mb-1">
                  Product Title
                </label>
                <input id="sp-field-2"
                  type="text"
                  value={formData.title}
                  onChange={(e) => setFormData((p) => ({ ...p, title: e.target.value }))}
                  placeholder="e.g. SIGNATURE MAGIC BOX"
                  className="w-full px-3.5 py-2 text-sm font-bold rounded-xl border border-stone-300 focus:outline-none focus:border-[#0284C7]"
                />
              </div>

              <div>
                <label htmlFor="sp-field-3" className="block text-xs font-semibold text-stone-600 mb-1">
                  Description
                </label>
                <textarea id="sp-field-3"
                  rows={3}
                  value={formData.description}
                  onChange={(e) => setFormData((p) => ({ ...p, description: e.target.value }))}
                  placeholder="Describe the aroma, traditional method, and health benefits..."
                  className="w-full px-3.5 py-2 text-sm rounded-xl border border-stone-300 focus:outline-none focus:border-[#0284C7]"
                />
              </div>
            </div>

            {/* Product Image Section */}
            <div className="bg-white p-6 rounded-2xl border border-stone-200/80 shadow-xs space-y-4">
              <h2 className="text-sm font-bold text-stone-800 border-b border-stone-100 pb-2 flex items-center gap-2">
                <Upload className="w-4 h-4 text-[#0284C7]" />
                <span>Product Showcase Image</span>
              </h2>

              <div className="flex items-center gap-4">
                <div className="relative w-20 h-20 rounded-xl overflow-hidden bg-stone-100 border border-stone-200 shrink-0">
                  {formData.image && (
                    <Image
                      src={formData.image}
                      alt={formData.title}
                      fill
                      className="object-cover"
                    />
                  )}
                </div>

                <div className="flex-1 space-y-2">
                  <div className="flex items-center gap-2">
                    <label className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#E0F2FE] text-[#0284C7] hover:bg-[#d9ecd8] text-xs font-semibold rounded-lg cursor-pointer transition-colors">
                      <Upload className="w-3.5 h-3.5" />
                      <span>{uploadingImage ? "Uploading..." : "Upload New Photo"}</span>
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={handleImageUpload}
                        disabled={uploadingImage}
                      />
                    </label>
                  </div>
                  <div>
                    <input
                      type="text"
                      value={formData.image}
                      onChange={(e) => setFormData((p) => ({ ...p, image: e.target.value }))}
                      placeholder="/images/buddy/prod-magic-box.png or URL"
                      className="w-full px-3 py-1.5 text-xs rounded-lg border border-stone-300 font-mono text-stone-600"
                    />
                  </div>
                </div>
              </div>
            </div>

            {/* Key Features / Pills */}
            <div className="bg-white p-6 rounded-2xl border border-stone-200/80 shadow-xs space-y-4">
              <div className="flex items-center justify-between border-b border-stone-100 pb-2">
                <h2 className="text-sm font-bold text-stone-800 flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-[#0284C7]" />
                  <span>Key Highlight Pills (3-4 Features)</span>
                </h2>
                <button
                  type="button"
                  onClick={addFeature}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-[#0284C7] hover:underline cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" /> Add Feature
                </button>
              </div>

              <div className="space-y-2.5">
                {formData.features?.map((feat, i) => (
                  <div key={i} className="flex items-center gap-2">
                    <select
                      aria-label={`Icon for feature ${i + 1}`}
                      value={feat.icon || "leaf"}
                      onChange={(e) => updateFeature(i, "icon", e.target.value)}
                      className="text-xs px-2.5 py-1.5 rounded-lg border border-stone-300 bg-stone-50"
                    >
                      <option value="drop">Drop (Aroma)</option>
                      <option value="leaf">Leaf (Natural)</option>
                      <option value="flask">Flask (Pure)</option>
                      <option value="flame">Flame (Traditional)</option>
                      <option value="heart">Heart (Loved)</option>
                      <option value="award">Award (Premium)</option>
                      <option value="sparkles">Sparkles</option>
                    </select>

                    <input
                      type="text"
                      value={feat.title}
                      onChange={(e) => updateFeature(i, "title", e.target.value)}
                      aria-label={`Title of feature ${i + 1}`}
                      placeholder="e.g. Rich Aroma"
                      className="flex-1 px-3 py-1.5 text-xs rounded-lg border border-stone-300 font-medium"
                    />

                    <button
                      type="button"
                      onClick={() => removeFeature(i)}
                      aria-label={`Remove feature ${i + 1}`}
                      className="p-1.5 text-[#736C66] hover:text-red-500 rounded-lg hover:bg-stone-100 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </div>

            {/* Prices come from the product */}
            <div className="bg-white p-6 rounded-2xl border border-stone-200/80 shadow-xs space-y-3">
              <div className="border-b border-stone-100 pb-2">
                <h2 className="text-sm font-bold text-stone-800 flex items-center gap-2">
                  <Package className="w-4 h-4 text-[#0284C7]" aria-hidden="true" />
                  <span>Prices shown on the home page</span>
                </h2>
                <p className="text-[11px] text-stone-500">
                  Read-only: taken from the linked product&apos;s pack sizes. Change prices on the product itself.
                </p>
              </div>
              {prices.length === 0 ? (
                <p className="text-xs text-stone-500">
                  {formData.productId ? "The linked product has no price available." : "Link a product to show prices and Add to Cart."}
                </p>
              ) : (
                <ul className="divide-y divide-stone-100">
                  {prices.map((v, i) => (
                    <li key={i} className="flex items-center justify-between py-2 text-sm">
                      <span className="font-semibold text-stone-700">{v.size}</span>
                      <span>
                        <strong className="text-[#0284C7]">₹{v.price}</strong>
                        {v.mrp ? <span className="ml-2 text-xs text-[#736C66] line-through">₹{v.mrp}</span> : null}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
              {linkedProduct && (
                <Link
                  href={`/admin/products/edit/${encodeURIComponent(linkedProduct.id)}`}
                  className="inline-flex min-h-[40px] items-center text-xs font-semibold text-[#0284C7] underline"
                >
                  Edit this product&apos;s prices
                </Link>
              )}
            </div>

            {/* Trust Badges */}
            <div className="bg-white p-6 rounded-2xl border border-stone-200/80 shadow-xs space-y-3">
              <h2 className="text-sm font-bold text-stone-800 border-b border-stone-100 pb-2">
                Trust Indicators
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="sp-field-4" className="block text-xs font-semibold text-stone-600 mb-1">
                    Badge 1 (Packaging)
                  </label>
                  <input id="sp-field-4"
                    type="text"
                    value={formData.trustBadges?.securePackagingText || ""}
                    onChange={(e) =>
                      setFormData((p) => ({
                        ...p,
                        trustBadges: {
                          ...p.trustBadges!,
                          securePackagingText: e.target.value,
                        },
                      }))
                    }
                    className="w-full px-3 py-1.5 text-xs rounded-lg border border-stone-300"
                  />
                </div>
                <div>
                  <label htmlFor="sp-field-5" className="block text-xs font-semibold text-stone-600 mb-1">
                    Badge 2 (Delivery)
                  </label>
                  <input id="sp-field-5"
                    type="text"
                    value={formData.trustBadges?.freshDeliveryText || ""}
                    onChange={(e) =>
                      setFormData((p) => ({
                        ...p,
                        trustBadges: {
                          ...p.trustBadges!,
                          freshDeliveryText: e.target.value,
                        },
                      }))
                    }
                    className="w-full px-3 py-1.5 text-xs rounded-lg border border-stone-300"
                  />
                </div>
              </div>
            </div>

          </div>

          {/* Right Column: Live Preview (5 cols) */}
          <div className="lg:col-span-5 sticky top-6 space-y-4">
            <div className="bg-white p-4 rounded-2xl border border-stone-200/80 shadow-xs">
              <div className="flex items-center justify-between pb-3 border-b border-stone-100 mb-3">
                <span className="text-xs font-bold text-stone-700 uppercase tracking-wider flex items-center gap-1.5">
                  <Eye className="w-4 h-4 text-[#0284C7]" />
                  <span>Customer Live Preview</span>
                </span>
                <span className="text-[10px] text-[#736C66]">Updates as you edit</span>
              </div>

              {/* Mini Interactive Preview Card */}
              <div className="bg-[#f6f5ed] border border-[#e5e2d6] rounded-2xl p-4 sm:p-5 text-left relative overflow-hidden">
                <div className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#0284C7]/10 text-[#0284C7] text-[9px] font-bold tracking-wider uppercase mb-2 border border-[#0284C7]/25">
                  <Sparkles className="w-2.5 h-2.5 text-[#0284C7]" />
                  <span>{formData.badge}</span>
                </div>

                <h3 className="font-serif text-xl sm:text-2xl font-bold text-[#0F2942] leading-tight mb-2">
                  {formData.title}
                </h3>

                <p className="text-stone-600 text-xs leading-relaxed mb-3 line-clamp-2">
                  {formData.description}
                </p>

                {/* Center Image */}
                <div className="relative w-full aspect-square max-w-[180px] mx-auto rounded-xl overflow-hidden bg-white shadow-xs my-3 border border-stone-200/60">
                  {formData.image && (
                    <Image
                      src={formData.image}
                      alt={formData.title}
                      fill
                      className="object-cover"
                    />
                  )}
                </div>

                {/* Feature Pills */}
                <div className="flex flex-wrap gap-1.5 mb-3">
                  {formData.features?.map((f, i) => (
                    <span
                      key={i}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded-full bg-white text-[10px] font-medium text-stone-700 border border-stone-200"
                    >
                      <Leaf className="w-2.5 h-2.5 text-[#0284C7]" />
                      {f.title}
                    </span>
                  ))}
                </div>

                {/* Variants Preview */}
                <div className="bg-white rounded-xl p-3 border border-stone-200">
                  <span className="text-[10px] font-bold text-stone-600 uppercase tracking-wider block mb-1.5">
                    Select Size
                  </span>
                  <div className="grid grid-cols-3 gap-1.5 mb-2.5">
                    {prices.slice(0, 3).map((v, i) => (
                      <div
                        key={i}
                        className={`text-center py-1 px-1 rounded-lg border text-[10px] ${
                          i === 0
                            ? "border-[#0284C7] bg-[#E0F2FE]/50 text-[#0284C7] font-bold"
                            : "border-stone-200 text-stone-600"
                        }`}
                      >
                        <p className="font-bold">{v.size}</p>
                        <p>₹{v.price}</p>
                      </div>
                    ))}
                  </div>

                  <button
                    type="button"
                    className="w-full py-2 rounded-lg bg-[#0284C7] text-white text-xs font-semibold flex items-center justify-center gap-1.5"
                  >
                    <span>{prices.length > 0 && linkedProduct ? "Add to Cart" : "View in shop"}</span>
                  </button>
                </div>
              </div>

            </div>

            {/* Quick Hint Card */}
            <div className="p-4 rounded-xl bg-amber-50/80 border border-amber-200/70 text-xs text-amber-900 leading-relaxed">
              <p className="font-bold mb-1 flex items-center gap-1">
                <Sparkles className="w-3.5 h-3.5 text-amber-600" />
                How to switch products next week:
              </p>
              <p>
                Choose another product in <strong>&quot;Linked product&quot;</strong> above, adjust the title, image and
                description if needed, then click <strong>&quot;Save Changes&quot;</strong>.
              </p>
            </div>
          </div>

        </div>

      </div>
    </AdminShell>
  );
}
