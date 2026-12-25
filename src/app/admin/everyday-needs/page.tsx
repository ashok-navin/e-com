"use client";

import React, { useState, useEffect } from "react";
import Image from "next/image";
import Link from "next/link";
import { AdminShell } from "@/components/admin/AdminShell";
import {
  Flame,
  Save,
  Upload,
  CheckCircle,
  Eye,
  ExternalLink,
  RefreshCw,
  Coffee,
  Cookie,
  UtensilsCrossed,
  Users,
  Home,
  Leaf,
  Sparkles,
  Sprout,
  Heart,
  Sun,
  Package,
  ArrowRight,
  Info,
  ChevronDown,
  Link2,
} from "lucide-react";
import { EverydayNeedsData, EverydayNeedItem } from "@/lib/everyday-needs-store";
import { Product, Category } from "@/types";

const AVAILABLE_ICONS = [
  { key: "coffee", label: "Coffee / Breakfast", icon: Coffee },
  { key: "cookie", label: "Snack / Treat", icon: Cookie },
  { key: "cooking", label: "Traditional Cooking", icon: UtensilsCrossed },
  { key: "family", label: "Family Essentials", icon: Users },
  { key: "home", label: "Natural Home Care", icon: Home },
  { key: "leaf", label: "Leaf", icon: Leaf },
  { key: "flame", label: "Flame", icon: Flame },
  { key: "sparkles", label: "Sparkles / Wellness", icon: Sparkles },
  { key: "sprout", label: "Sprout / Fresh", icon: Sprout },
  { key: "heart", label: "Heart / Care", icon: Heart },
  { key: "sun", label: "Sun / Daily Glow", icon: Sun },
  { key: "package", label: "Package / Staples", icon: Package },
];

const DEFAULT_NEEDS: EverydayNeedsData = {
  sectionHeading: "Shop by Your Everyday Needs",
  sectionSubtitle: "Find the right essentials for every moment of your day.",
  items: [
    {
      id: "need_1",
      title: "Daily Essentials",
      subtitle: "Shop daily essentials",
      image: "/images/buddy/prod-bouquet.png",
      iconName: "coffee",
      href: "/category/daily-essentials",
    },
    {
      id: "need_2",
      title: "Wooden Crafts",
      subtitle: "Shop wooden crafts",
      image: "/images/buddy/prod-magic-box.png",
      iconName: "cookie",
      href: "/category/wooden-crafts",
    },
    {
      id: "need_3",
      title: "Bamboo Crafts",
      subtitle: "Shop bamboo crafts",
      image: "/images/buddy/prod-toys.png",
      iconName: "cooking",
      href: "/category/bamboo-crafts",
    },
    {
      id: "need_4",
      title: "Family Essentials",
      subtitle: "Browse all products",
      image: "/images/buddy/prod-chocolate-gift.png",
      iconName: "family",
      href: "/shop",
    },
    {
      id: "need_5",
      title: "Eco Essentials",
      subtitle: "Shop daily eco essentials",
      image: "/images/buddy/prod-bouquet.png",
      iconName: "home",
      href: "/category/daily-eco-essentials",
    },
  ],
};

export default function AdminEverydayNeedsPage() {
  const [loading, setLoading] = useState<boolean>(true);
  const [saving, setSaving] = useState<boolean>(false);
  const [savedSuccess, setSavedSuccess] = useState<boolean>(false);
  const [uploadingIndex, setUploadingIndex] = useState<number | null>(null);

  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [formData, setFormData] = useState<EverydayNeedsData>(DEFAULT_NEEDS);
  const [activeSlot, setActiveSlot] = useState<number>(0);

  // Load Initial Data
  useEffect(() => {
    async function loadData() {
      try {
        const [needsRes, prodRes, catRes] = await Promise.all([
          fetch("/api/everyday-needs"),
          fetch("/api/products"),
          fetch("/api/categories"),
        ]);

        if (needsRes.ok) {
          const nJson = await needsRes.json();
          if (nJson.success && nJson.data) {
            setFormData(nJson.data);
          }
        }

        if (prodRes.ok) {
          const pJson = await prodRes.json();
          if (pJson.products) {
            setProducts(pJson.products);
          }
        }

        if (catRes.ok) {
          const cJson = await catRes.json();
          if (cJson.categories) {
            setCategories(cJson.categories);
          }
        }
      } catch (err) {
        console.error("Failed to load everyday needs data:", err);
      } finally {
        setLoading(false);
      }
    }
    loadData();
  }, []);

  // Update item field
  const handleItemChange = (
    index: number,
    field: keyof EverydayNeedItem,
    value: string
  ) => {
    setFormData((prev) => {
      const updated = [...prev.items];
      if (field === "title") {
        const cleanSlug = value
          .toLowerCase()
          .trim()
          .replace(/[^\w\s-]/g, "")
          .replace(/[\s_-]+/g, "-")
          .replace(/^-+|-+$/g, "");

        // Check if title matches an existing category or product
        const matchedProd = products.find(
          (p) => p.name.trim().toLowerCase() === value.trim().toLowerCase()
        );
        const matchedCat = categories.find(
          (c) => c.name.trim().toLowerCase() === value.trim().toLowerCase()
        );

        let autoHref = "/shop";
        if (matchedProd) {
          autoHref = `/product/${matchedProd.slug}`;
        } else if (matchedCat) {
          autoHref = `/category/${matchedCat.slug}`;
        } else if (cleanSlug) {
          autoHref = `/category/${cleanSlug}`;
        }

        updated[index] = {
          ...updated[index],
          title: value,
          href: autoHref,
        };
      } else {
        updated[index] = { ...updated[index], [field]: value };
      }
      return { ...prev, items: updated };
    });
  };

  // Quick Load from Product
  const handleQuickLoadProduct = (index: number, productId: string) => {
    if (!productId) return;
    const prod = products.find((p) => p.id === productId);
    if (!prod) return;

    setFormData((prev) => {
      const updated = [...prev.items];
      updated[index] = {
        ...updated[index],
        title: prod.name,
        subtitle: prod.badge || prod.category || "Buddy Craftwork",
        image: prod.image || updated[index].image,
        href: `/product/${prod.slug}`,
        productId: prod.id,
      };
      return { ...prev, items: updated };
    });
  };

  // Quick Load from Category
  const handleQuickLoadCategory = (index: number, categorySlug: string) => {
    if (!categorySlug) return;
    const cat = categories.find((c) => c.slug === categorySlug);
    if (!cat) return;

    setFormData((prev) => {
      const updated = [...prev.items];
      updated[index] = {
        ...updated[index],
        title: cat.name,
        subtitle: cat.description ? cat.description.slice(0, 40) + "..." : "Explore Collection",
        image: cat.image || updated[index].image,
        href: `/category/${cat.slug}`,
      };
      return { ...prev, items: updated };
    });
  };

  // Upload image for specific slot
  const handleImageUpload = async (
    index: number,
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setUploadingIndex(index);
    try {
      const data = new FormData();
      data.append("file", file);
      data.append("bucket", "category-images");

      const res = await fetch("/api/upload", {
        method: "POST",
        body: data,
      });

      if (!res.ok) throw new Error("Upload failed");
      const json = await res.json();
      if (json.success && json.url) {
        handleItemChange(index, "image", json.url);
      }
    } catch (err) {
      alert("Failed to upload image. Please try again.");
      console.error(err);
    } finally {
      setUploadingIndex(null);
    }
  };

  // Save changes
  const handleSave = async () => {
    setSaving(true);
    setSavedSuccess(false);

    try {
      const res = await fetch("/api/everyday-needs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(formData),
      });

      if (!res.ok) throw new Error("Failed to save");
      const json = await res.json();

      if (json.success) {
        setSavedSuccess(true);
        setTimeout(() => setSavedSuccess(false), 4000);
      } else {
        throw new Error(json.error || "Save failed");
      }
    } catch (err: any) {
      alert(err.message || "Could not save configuration.");
      console.error(err);
    } finally {
      setSaving(false);
    }
  };

  // Reset to Defaults
  const handleReset = () => {
    if (
      confirm(
        "Are you sure you want to reset all 5 Everyday Needs cards to standard defaults?"
      )
    ) {
      setFormData(DEFAULT_NEEDS);
    }
  };

  const getIconComponent = (iconName: string) => {
    const found = AVAILABLE_ICONS.find((i) => i.key === iconName);
    return found ? found.icon : Leaf;
  };

  if (loading) {
    return (
      <AdminShell title="Everyday Needs">
        <div className="flex h-[60vh] items-center justify-center">
          <div className="flex items-center gap-3 text-stone-500">
            <RefreshCw className="h-5 w-5 animate-spin text-[#0284C7]" />
            <span className="text-sm font-medium">Loading Everyday Needs configuration...</span>
          </div>
        </div>
      </AdminShell>
    );
  }

  return (
    <AdminShell title="Everyday Needs">
      <div className="p-4 sm:p-6 lg:p-8 space-y-6 max-w-7xl mx-auto">
        {/* Top Header & Actions */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-6 rounded-2xl border border-stone-200 shadow-sm">
          <div>
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-brand-primaryLight text-brand-primaryDark text-xs font-semibold uppercase tracking-wider mb-2 border border-brand-cream200">
              <Flame className="w-3.5 h-3.5 text-[#0284C7]" />
              Storefront Customization
            </div>
            <h1 className="text-2xl font-bold text-stone-900 tracking-tight">
              Shop by Everyday Needs (5 Cards Module)
            </h1>
            <p className="text-stone-500 text-sm mt-1">
              Easily customize the 5 featured cards on the category page daily, weekly, or whenever you want.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <Link
              href="/category"
              target="_blank"
              className="inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-semibold text-stone-700 bg-stone-100 hover:bg-stone-200 rounded-xl transition"
            >
              <Eye className="w-4 h-4 text-stone-500" />
              View on Storefront
              <ExternalLink className="w-3.5 h-3.5 text-[#736C66]" />
            </Link>

            <button
              onClick={handleReset}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-semibold text-stone-600 hover:text-stone-900 bg-white border border-stone-300 hover:border-stone-400 rounded-xl transition"
              title="Reset to default items"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Reset Defaults
            </button>

            <button
              onClick={handleSave}
              disabled={saving}
              className={`inline-flex items-center gap-2 px-5 py-2.5 rounded-xl font-semibold text-xs tracking-wide text-white shadow transition ${
                saving
                  ? "bg-[#0284C7]/70 cursor-wait"
                  : "bg-[#0284C7] hover:bg-[#025602] active:scale-[0.98]"
              }`}
            >
              {saving ? (
                <>
                  <RefreshCw className="w-4 h-4 animate-spin" />
                  Saving...
                </>
              ) : savedSuccess ? (
                <>
                  <CheckCircle className="w-4 h-4 text-brand-gold" />
                  Saved Successfully!
                </>
              ) : (
                <>
                  <Save className="w-4 h-4" />
                  Save Changes
                </>
              )}
            </button>
          </div>
        </div>

        {/* Success Alert */}
        {savedSuccess && (
          <div className="flex items-center gap-3 p-4 bg-brand-primaryLight border border-brand-cream200 text-emerald-900 rounded-xl text-sm font-medium animate-fadeIn">
            <CheckCircle className="w-5 h-5 text-brand-primary shrink-0" />
            <div>
              <p className="font-semibold">Everyday Needs updated live!</p>
              <p className="text-xs text-brand-primary mt-0.5">
                The storefront category page is now reflecting these changes.
              </p>
            </div>
          </div>
        )}

        {/* Section Heading & Subtitle Configuration */}
        <div className="bg-white p-6 rounded-2xl border border-stone-200 shadow-sm space-y-4">
          <div className="flex items-center gap-2 text-stone-800 font-bold text-base">
            <Sparkles className="w-4 h-4 text-[#0284C7]" />
            Section Title & Subtitle (Category Page Header)
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-stone-700 mb-1.5">
                Section Heading
              </label>
              <input
                type="text"
                value={formData.sectionHeading}
                onChange={(e) =>
                  setFormData((prev) => ({
                    ...prev,
                    sectionHeading: e.target.value,
                  }))
                }
                placeholder="Shop by Your Everyday Needs"
                className="w-full px-3.5 py-2.5 text-sm bg-stone-50 border border-stone-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#0284C7]/20 focus:border-[#0284C7] transition"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-stone-700 mb-1.5">
                Section Subtitle
              </label>
              <input
                type="text"
                value={formData.sectionSubtitle}
                onChange={(e) =>
                  setFormData((prev) => ({
                    ...prev,
                    sectionSubtitle: e.target.value,
                  }))
                }
                placeholder="Find the right essentials for every moment of your day."
                className="w-full px-3.5 py-2.5 text-sm bg-stone-50 border border-stone-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#0284C7]/20 focus:border-[#0284C7] transition"
              />
            </div>
          </div>
        </div>

        {/* Card Slots Tabs / Selector */}
        <div className="flex items-center gap-2 overflow-x-auto pb-1 scrollbar-none">
          {formData.items.map((item, idx) => {
            const Icon = getIconComponent(item.iconName);
            const isActive = activeSlot === idx;
            return (
              <button
                key={item.id || idx}
                onClick={() => setActiveSlot(idx)}
                className={`flex items-center gap-2 px-4 py-2.5 rounded-xl font-medium text-xs whitespace-nowrap transition border ${
                  isActive
                    ? "bg-[#0284C7] text-white border-[#0284C7] shadow-sm shadow-emerald-900/10"
                    : "bg-white text-stone-600 hover:text-stone-900 border-stone-200 hover:border-stone-300"
                }`}
              >
                <div
                  className={`w-5 h-5 rounded-md flex items-center justify-center shrink-0 ${
                    isActive ? "bg-white/20 text-white" : "bg-stone-100 text-stone-500"
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                </div>
                <span>Slot {idx + 1}: {item.title || `Card ${idx + 1}`}</span>
              </button>
            );
          })}
        </div>

        {/* Active Slot Editor & Live Card Preview */}
        {formData.items[activeSlot] && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Left: Slot Editor Form (7 cols) */}
            <div className="lg:col-span-7 bg-white p-6 rounded-2xl border border-stone-200 shadow-sm space-y-6">
              <div className="flex items-center justify-between pb-4 border-b border-stone-100">
                <div>
                  <span className="text-[11px] font-bold uppercase tracking-wider text-[#0284C7] bg-brand-primaryLight px-2.5 py-1 rounded-md">
                    Card #{activeSlot + 1}
                  </span>
                  <h2 className="text-lg font-bold text-stone-900 mt-1">
                    Edit Card Details
                  </h2>
                </div>
                <div className="text-xs text-[#736C66]">
                  Slot {activeSlot + 1} of {formData.items.length}
                </div>
              </div>

              {/* Quick autofill helpers */}
              <div className="p-4 bg-brand-primaryLight/50 rounded-xl border border-brand-primaryLight space-y-3">
                <div className="flex items-center gap-1.5 text-xs font-bold text-emerald-900">
                  <Sparkles className="w-3.5 h-3.5 text-[#0284C7]" />
                  Quick Autofill (Optional)
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <div>
                    <label className="block text-stone-600 font-medium mb-1">
                      From Existing Product:
                    </label>
                    <select
                      aria-label="Fill from an existing product"
                      value=""
                      onChange={(e) => {
                        handleQuickLoadProduct(activeSlot, e.target.value);
                      }}
                      className="w-full px-2.5 py-2 text-xs bg-white border border-stone-200 rounded-lg text-stone-700 focus:outline-none focus:border-[#0284C7]"
                    >
                      <option value="">Choose a product to populate...</option>
                      {products.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name} ({p.category || "Item"})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-stone-600 font-medium mb-1">
                      From Category:
                    </label>
                    <select
                      aria-label="Fill from a category"
                      value=""
                      onChange={(e) => {
                        handleQuickLoadCategory(activeSlot, e.target.value);
                      }}
                      className="w-full px-2.5 py-2 text-xs bg-white border border-stone-200 rounded-lg text-stone-700 focus:outline-none focus:border-[#0284C7]"
                    >
                      <option value="">Choose a category to populate...</option>
                      {categories.map((c) => (
                        <option key={c.slug} value={c.slug}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>

              {/* Form Inputs */}
              <div className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-stone-700 mb-1.5">
                      Card Title *
                    </label>
                    <input
                      type="text"
                      value={formData.items[activeSlot].title}
                      onChange={(e) =>
                        handleItemChange(activeSlot, "title", e.target.value)
                      }
                      placeholder="e.g. Daily Essentials"
                      className="w-full px-3.5 py-2.5 text-sm bg-stone-50 border border-stone-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#0284C7]/20 focus:border-[#0284C7]"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-stone-700 mb-1.5">
                      Subtitle / Tagline
                    </label>
                    <input
                      type="text"
                      value={formData.items[activeSlot].subtitle || ""}
                      onChange={(e) =>
                        handleItemChange(activeSlot, "subtitle", e.target.value)
                      }
                      placeholder="e.g. Wholesome morning energy"
                      className="w-full px-3.5 py-2.5 text-sm bg-stone-50 border border-stone-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#0284C7]/20 focus:border-[#0284C7]"
                    />
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="block text-xs font-semibold text-stone-700">
                      Destination URL (Auto-Generated)
                    </label>
                    <span className="text-[10px] font-medium text-brand-primary bg-brand-primaryLight px-2 py-0.5 rounded-full border border-brand-cream200 flex items-center gap-1">
                      <span className="w-1.5 h-1.5 rounded-full bg-brand-primary animate-pulse" />
                      Auto-synced from title
                    </span>
                  </div>
                  <div className="flex items-center gap-2.5 px-3.5 py-2.5 bg-stone-100 border border-stone-200 rounded-xl text-stone-700 select-all">
                    <Link2 className="w-4 h-4 text-[#0284C7] shrink-0" />
                    <span className="font-mono text-xs text-[#0284C7] font-semibold break-all">
                      {formData.items[activeSlot].href || "/shop"}
                    </span>
                  </div>
                  <p className="text-[11px] text-[#736C66] mt-1">
                    Slug updates automatically when you type a title or pick an existing product/category above.
                  </p>
                </div>

                {/* Icon Picker */}
                <div>
                  <label className="block text-xs font-semibold text-stone-700 mb-1.5">
                    Select Card Icon
                  </label>
                  <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
                    {AVAILABLE_ICONS.map((ico) => {
                      const IconComp = ico.icon;
                      const isSelected =
                        formData.items[activeSlot].iconName === ico.key;
                      return (
                        <button
                          key={ico.key}
                          type="button"
                          onClick={() =>
                            handleItemChange(activeSlot, "iconName", ico.key)
                          }
                          className={`flex items-center gap-2 p-2 rounded-xl text-left border transition ${
                            isSelected
                              ? "bg-brand-primaryLight border-[#0284C7] text-[#0284C7] font-bold shadow-xs"
                              : "bg-white border-stone-200 text-stone-600 hover:border-stone-300"
                          }`}
                        >
                          <div
                            className={`w-6 h-6 rounded-lg flex items-center justify-center shrink-0 ${
                              isSelected
                                ? "bg-[#0284C7] text-white"
                                : "bg-stone-100 text-stone-500"
                            }`}
                          >
                            <IconComp className="w-3.5 h-3.5" />
                          </div>
                          <span className="text-[11px] truncate">{ico.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Image Upload & URL */}
                <div>
                  <label className="block text-xs font-semibold text-stone-700 mb-1.5">
                    Card Background Image *
                  </label>
                  <div className="flex flex-col sm:flex-row gap-3 items-start sm:items-center">
                    <div className="flex-1 w-full">
                      <input
                        type="text"
                        value={formData.items[activeSlot].image}
                        onChange={(e) =>
                          handleItemChange(activeSlot, "image", e.target.value)
                        }
                        placeholder="/images/buddy/prod-bouquet.png or https://..."
                        className="w-full px-3.5 py-2.5 text-sm bg-stone-50 border border-stone-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#0284C7]/20 focus:border-[#0284C7] text-xs font-mono"
                      />
                    </div>
                    <label className="inline-flex items-center gap-2 px-4 py-2.5 bg-stone-100 hover:bg-stone-200 text-stone-700 text-xs font-semibold rounded-xl cursor-pointer transition shrink-0">
                      <Upload className="w-3.5 h-3.5 text-stone-500" />
                      <span>
                        {uploadingIndex === activeSlot
                          ? "Uploading..."
                          : "Upload Image"}
                      </span>
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => handleImageUpload(activeSlot, e)}
                        disabled={uploadingIndex === activeSlot}
                      />
                    </label>
                  </div>
                  <p className="text-[11px] text-[#736C66] mt-1">
                    Recommended resolution: 600x800 or 800x1000 portrait aspect ratio.
                  </p>
                </div>
              </div>
            </div>

            {/* Right: Live Visual Preview for Current Slot (5 cols) */}
            <div className="lg:col-span-5 space-y-4">
              <div className="bg-white p-6 rounded-2xl border border-stone-200 shadow-sm space-y-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2 text-stone-800 font-bold text-sm">
                    <Eye className="w-4 h-4 text-[#0284C7]" />
                    Live Card Preview
                  </div>
                  <span className="text-[11px] text-[#736C66]">
                    Exactly as rendered
                  </span>
                </div>

                {/* The card preview */}
                <div className="relative h-96 rounded-2xl overflow-hidden shadow-lg border border-stone-200/50 group bg-stone-900">
                  {formData.items[activeSlot].image ? (
                    <Image
                      src={formData.items[activeSlot].image}
                      alt={formData.items[activeSlot].title || "Preview"}
                      fill
                      className="object-cover"
                      sizes="(max-width: 768px) 100vw, 400px"
                    />
                  ) : (
                    <div className="absolute inset-0 bg-stone-800 flex items-center justify-center text-stone-500 text-xs">
                      No Image Selected
                    </div>
                  )}

                  {/* Gradient overlay */}
                  <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/40 to-transparent" />

                  {/* Icon badge */}
                  <div className="absolute top-4 left-4 w-10 h-10 rounded-full bg-white/20 backdrop-blur-md flex items-center justify-center border border-white/20 text-white shadow-sm">
                    {React.createElement(
                      getIconComponent(formData.items[activeSlot].iconName),
                      { className: "w-5 h-5" }
                    )}
                  </div>

                  {/* Card bottom details */}
                  <div className="absolute bottom-0 inset-x-0 p-5 text-white">
                    <p className="text-[11px] text-brand-gold font-medium tracking-wide uppercase">
                      {formData.items[activeSlot].subtitle || "Lifestyle Collection"}
                    </p>
                    <h3 className="font-serif text-xl font-bold leading-snug mt-1">
                      {formData.items[activeSlot].title || "Card Title"}
                    </h3>

                    <div className="mt-4 flex items-center gap-2 text-xs font-semibold text-white/90">
                      <span>Explore Collection</span>
                      <ArrowRight className="w-4 h-4 text-brand-gold" />
                    </div>
                  </div>
                </div>

                <div className="p-3 bg-stone-50 rounded-xl text-xs text-stone-500 flex items-center gap-2">
                  <Info className="w-4 h-4 text-[#0284C7] shrink-0" />
                  <span>
                    Links to:{" "}
                    <code className="text-[#0284C7] font-semibold break-all">
                      {formData.items[activeSlot].href || "/"}
                    </code>
                  </span>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* All 5 Cards Overview Strip */}
        <div className="bg-white p-6 rounded-2xl border border-stone-200 shadow-sm space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-base font-bold text-stone-900">
                All 5 Everyday Needs Cards (Storefront Row)
              </h3>
              <p className="text-xs text-stone-500">
                Click any card to quickly edit its contents.
              </p>
            </div>
            <span className="text-xs font-semibold text-[#736C66]">
              5 of 5 Slots Filled
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-4">
            {formData.items.map((item, idx) => {
              const Icon = getIconComponent(item.iconName);
              const isSelected = activeSlot === idx;
              return (
                <div
                  key={item.id || idx}
                  onClick={() => setActiveSlot(idx)}
                  className={`cursor-pointer relative h-64 rounded-xl overflow-hidden shadow-sm transition-all duration-200 border-2 ${
                    isSelected
                      ? "border-[#0284C7] scale-[1.02] shadow-md"
                      : "border-transparent hover:border-stone-300"
                  }`}
                >
                  {item.image ? (
                    <Image
                      src={item.image}
                      alt={item.title}
                      fill
                      className="object-cover"
                      sizes="200px"
                    />
                  ) : (
                    <div className="absolute inset-0 bg-stone-800" />
                  )}

                  <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/30 to-black/20" />

                  <div className="absolute top-2.5 left-2.5 w-7 h-7 rounded-full bg-white/20 backdrop-blur-md flex items-center justify-center text-white border border-white/20">
                    <Icon className="w-3.5 h-3.5" />
                  </div>

                  <div className="absolute top-2.5 right-2.5 bg-black/50 backdrop-blur-md px-2 py-0.5 rounded text-[10px] font-bold text-white uppercase tracking-wider">
                    #{idx + 1}
                  </div>

                  <div className="absolute bottom-0 inset-x-0 p-3 text-white">
                    <p className="text-[10px] text-brand-gold truncate">
                      {item.subtitle || "Everyday Need"}
                    </p>
                    <p className="font-serif font-bold text-sm leading-tight mt-0.5 line-clamp-2">
                      {item.title}
                    </p>
                    <p className="text-[10px] text-white/60 font-mono mt-1 truncate">
                      {item.href}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </AdminShell>
  );
}
