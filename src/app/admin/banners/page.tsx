"use client";

import React, { useState, useEffect, useRef } from "react";
import Image from "next/image";
import { AdminShell } from "@/components/admin/AdminShell";
import {
  Upload, RotateCcw, Check, Save, ExternalLink,
  Layers, Home, BookOpen, ShoppingBag, Grid, Phone, Lock,
  AlertCircle, Eye, RefreshCw
} from "lucide-react";

interface BannerConfig {
  key: string;
  title: string;
  page: "home" | "story" | "shop" | "category" | "contact" | "login";
  section: string;
  description: string;
  recommendedSize: string;
  aspectRatio: string;
  defaultUrl: string;
}

const BANNER_CONFIGS: BannerConfig[] = [
  // ── HOME PAGE ──
  {
    key: "home_hero_desktop",
    title: "Home hero — desktop",
    page: "home",
    section: "Hero Section (Desktop)",
    description: "Wide edge-to-edge hero banner shown at the top of the home page on desktop and laptop screens.",
    recommendedSize: "1920 × 750 px (Wide)",
    aspectRatio: "aspect-[21/9]",
    defaultUrl: "/images/buddy/hero-desktop.png",
  },
  {
    key: "home_hero_mobile_1",
    title: "Home hero — mobile slide 1",
    page: "home",
    section: "Hero Section (Mobile)",
    description: "Slide 1 in the auto-rotating mobile hero carousel on the home page.",
    recommendedSize: "800 × 800 px (Square)",
    aspectRatio: "aspect-square",
    defaultUrl: "/images/buddy/prod-magic-box.png",
  },
  {
    key: "home_hero_mobile_2",
    title: "Home hero — mobile slide 2",
    page: "home",
    section: "Hero Section (Mobile)",
    description: "Slide 2 in the auto-rotating mobile hero carousel on the home page.",
    recommendedSize: "800 × 800 px (Square)",
    aspectRatio: "aspect-square",
    defaultUrl: "/images/buddy/prod-bouquet.png",
  },
  {
    key: "home_hero_mobile_3",
    title: "Home hero — mobile slide 3",
    page: "home",
    section: "Hero Section (Mobile)",
    description: "Slide 3 in the auto-rotating mobile hero carousel on the home page.",
    recommendedSize: "800 × 800 px (Square)",
    aspectRatio: "aspect-square",
    defaultUrl: "/images/buddy/prod-keychains.png",
  },
  {
    key: "home_brand_promise",
    title: "Home — brand promise banner",
    page: "home",
    section: "Brand Promise Section",
    description: "Wide background banner shown after the featured products section on the home page.",
    recommendedSize: "1920 × 700 px (Wide)",
    aspectRatio: "aspect-[16/7]",
    defaultUrl: "/images/buddy/prod-cards.png",
  },
  {
    key: "home_lifestyle_family",
    title: "Home — lifestyle banner",
    page: "home",
    section: "Lifestyle Section",
    description: "Landscape lifestyle image shown in the lifestyle section of the home page.",
    recommendedSize: "1200 × 800 px (Landscape)",
    aspectRatio: "aspect-[16/10]",
    defaultUrl: "/images/buddy/prod-chocolate-gift.png",
  },
  {
    key: "home_direct_store_milk",
    title: "Store visit section (unused unless client confirms a physical store)",
    page: "home",
    section: "Store Visit Section",
    description: "Image for the store visit card on the home page. Only shown if a physical store is confirmed.",
    recommendedSize: "1000 × 600 px",
    aspectRatio: "aspect-[16/10]",
    defaultUrl: "/images/buddy/prod-chocolate-gift.png",
  },
  {
    key: "home_community_bg",
    title: "Home — community newsletter background",
    page: "home",
    section: "Footer Newsletter Section",
    description: "Subtle background banner placed directly above the footer newsletter signup.",
    recommendedSize: "1920 × 500 px",
    aspectRatio: "aspect-[21/6]",
    defaultUrl: "/images/buddy/hero-desktop.png",
  },

  // ── OUR STORY PAGE ──
  {
    key: "story_hero_slide_1",
    title: "Our Story — top banner slide 1",
    page: "story",
    section: "Hero Header Slides",
    description: "First slide in the top banner of the Our Story page.",
    recommendedSize: "1920 × 700 px",
    aspectRatio: "aspect-[16/7]",
    defaultUrl: "/images/buddy/prod-cards.png",
  },
  {
    key: "story_hero_slide_2",
    title: "Our Story — top banner slide 2",
    page: "story",
    section: "Hero Header Slides",
    description: "Second slide in the top banner of the Our Story page.",
    recommendedSize: "1920 × 700 px",
    aspectRatio: "aspect-[16/7]",
    defaultUrl: "/images/buddy/prod-chocolate-gift.png",
  },
  {
    key: "story_hero_slide_3",
    title: "Our Story — top banner slide 3",
    page: "story",
    section: "Hero Header Slides",
    description: "Third slide in the top banner of the Our Story page.",
    recommendedSize: "1920 × 700 px",
    aspectRatio: "aspect-[16/7]",
    defaultUrl: "/images/buddy/hero-desktop.png",
  },
  {
    key: "story_founder_bhuvanesh",
    title: "Our Story — team/founder portrait (pending client photo)",
    page: "story",
    section: "Team / Founder Profile Card",
    description: "Portrait image for the team/founder profile card on the Our Story page. Replace once the client supplies a photo.",
    recommendedSize: "800 × 1000 px (Portrait)",
    aspectRatio: "aspect-[4/5]",
    defaultUrl: "/images/buddy/prod-cards.png",
  },
  {
    key: "story_journey_chapter_1",
    title: "Our Story — chapter image 1",
    page: "story",
    section: "Brand Journey Timeline",
    description: "Image for chapter 1 of the journey timeline on the Our Story page.",
    recommendedSize: "900 × 650 px",
    aspectRatio: "aspect-[4/3]",
    defaultUrl: "/images/buddy/prod-magic-box.png",
  },
  {
    key: "story_journey_chapter_2",
    title: "Our Story — chapter image 2",
    page: "story",
    section: "Brand Journey Timeline",
    description: "Image for chapter 2 of the journey timeline on the Our Story page.",
    recommendedSize: "900 × 650 px",
    aspectRatio: "aspect-[4/3]",
    defaultUrl: "/images/buddy/prod-toys.png",
  },
  {
    key: "story_journey_chapter_3",
    title: "Our Story — chapter image 3",
    page: "story",
    section: "Brand Journey Timeline",
    description: "Image for chapter 3 of the journey timeline on the Our Story page.",
    recommendedSize: "900 × 650 px",
    aspectRatio: "aspect-[4/3]",
    defaultUrl: "/images/buddy/prod-bouquet.png",
  },
  {
    key: "story_journey_chapter_4",
    title: "Our Story — chapter image 4",
    page: "story",
    section: "Brand Journey Timeline",
    description: "Image for chapter 4 of the journey timeline on the Our Story page.",
    recommendedSize: "900 × 650 px",
    aspectRatio: "aspect-[4/3]",
    defaultUrl: "/images/buddy/prod-bouquet.png",
  },
  {
    key: "story_journey_chapter_5",
    title: "Our Story — chapter image 5",
    page: "story",
    section: "Brand Journey Timeline",
    description: "Image for chapter 5 of the journey timeline on the Our Story page.",
    recommendedSize: "900 × 650 px",
    aspectRatio: "aspect-[4/3]",
    defaultUrl: "/images/buddy/prod-magic-box.png",
  },
  {
    key: "story_journey_chapter_6",
    title: "Store visit section (unused unless client confirms a physical store)",
    page: "story",
    section: "Brand Journey Timeline",
    description: "Image for chapter 6 of the journey timeline on the Our Story page. Only relevant if a physical store is confirmed.",
    recommendedSize: "900 × 650 px",
    aspectRatio: "aspect-[4/3]",
    defaultUrl: "/images/buddy/prod-chocolate-gift.png",
  },
  {
    key: "story_promise_banner",
    title: "Our Story — brand values banner",
    page: "story",
    section: "Brand Values Section",
    description: "Wide background banner for the brand values section of the Our Story page.",
    recommendedSize: "1920 × 700 px (Wide)",
    aspectRatio: "aspect-[16/7]",
    defaultUrl: "/images/buddy/prod-cards.png",
  },

  // ── SHOP PAGE ──
  {
    key: "shop_hero_slide_1",
    title: "Shop — top banner slide 1",
    page: "shop",
    section: "Header Hero Slides",
    description: "Slide 1 in the top banner carousel on the Shop page.",
    recommendedSize: "1920 × 650 px",
    aspectRatio: "aspect-[16/6]",
    defaultUrl: "/images/buddy/hero-desktop.png",
  },
  {
    key: "shop_hero_slide_2",
    title: "Shop — top banner slide 2",
    page: "shop",
    section: "Header Hero Slides",
    description: "Slide 2 in the top banner carousel on the Shop page.",
    recommendedSize: "1920 × 650 px",
    aspectRatio: "aspect-[16/6]",
    defaultUrl: "/images/buddy/prod-magic-box.png",
  },
  {
    key: "shop_hero_slide_3",
    title: "Shop — top banner slide 3",
    page: "shop",
    section: "Header Hero Slides",
    description: "Slide 3 in the top banner carousel on the Shop page.",
    recommendedSize: "1920 × 650 px",
    aspectRatio: "aspect-[16/6]",
    defaultUrl: "/images/buddy/prod-toys.png",
  },

  // ── CATEGORIES PAGE ──
  {
    key: "category_header_banner",
    title: "Categories — header banner",
    page: "category",
    section: "Top Featured Banner",
    description: "Featured banner shown at the top of the Categories page.",
    recommendedSize: "1400 × 600 px",
    aspectRatio: "aspect-[16/8]",
    defaultUrl: "/images/buddy/prod-chocolate-gift.png",
  },
  {
    key: "category_hero_slide_1",
    title: "Categories — carousel slide 1",
    page: "category",
    section: "Hero Carousel Slides",
    description: "First slide in the category banner carousel.",
    recommendedSize: "1920 × 650 px",
    aspectRatio: "aspect-[16/6]",
    defaultUrl: "/images/buddy/prod-bouquet.png",
  },
  {
    key: "category_hero_slide_2",
    title: "Categories — carousel slide 2",
    page: "category",
    section: "Hero Carousel Slides",
    description: "Second slide in the category banner carousel.",
    recommendedSize: "1920 × 650 px",
    aspectRatio: "aspect-[16/6]",
    defaultUrl: "/images/buddy/prod-magic-box.png",
  },
  {
    key: "category_hero_slide_3",
    title: "Categories — carousel slide 3",
    page: "category",
    section: "Hero Carousel Slides",
    description: "Third slide in the category banner carousel.",
    recommendedSize: "1920 × 650 px",
    aspectRatio: "aspect-[16/6]",
    defaultUrl: "/images/buddy/prod-toys.png",
  },

  // ── CONTACT PAGE ──
  {
    key: "contact_hero_slide_1",
    title: "Contact — top banner slide 1",
    page: "contact",
    section: "Top Header Slides",
    description: "First slide in the Contact page top hero banner.",
    recommendedSize: "1920 × 600 px",
    aspectRatio: "aspect-[16/6]",
    defaultUrl: "/images/buddy/hero-desktop.png",
  },
  {
    key: "contact_hero_slide_2",
    title: "Contact — top banner slide 2",
    page: "contact",
    section: "Top Header Slides",
    description: "Second slide in the Contact page top hero banner.",
    recommendedSize: "1920 × 600 px",
    aspectRatio: "aspect-[16/6]",
    defaultUrl: "/images/buddy/prod-chocolate-gift.png",
  },
  {
    key: "contact_hero_slide_3",
    title: "Contact — top banner slide 3",
    page: "contact",
    section: "Top Header Slides",
    description: "Third slide in the Contact page top hero banner.",
    recommendedSize: "1920 × 600 px",
    aspectRatio: "aspect-[16/6]",
    defaultUrl: "/images/buddy/prod-cards.png",
  },
  {
    key: "contact_products_card",
    title: "Contact — support card image",
    page: "contact",
    section: "Inquiry Card Showcase",
    description: "Product image shown beside the inquiry form on the Contact page.",
    recommendedSize: "900 × 650 px",
    aspectRatio: "aspect-[4/3]",
    defaultUrl: "/images/buddy/prod-magic-box.png",
  },

  // ── LOGIN PAGE ──
  {
    key: "login_card_image",
    title: "Login — card image",
    page: "login",
    section: "Auth Card Illustration",
    description: "Square image shown in the card on the login/signup page.",
    recommendedSize: "800 × 800 px (Square)",
    aspectRatio: "aspect-square",
    defaultUrl: "/images/buddy/prod-keychains.png",
  },
  {
    key: "login_bg_banner",
    title: "Login — background banner",
    page: "login",
    section: "Auth Page Backdrop",
    description: "Backdrop banner shown behind the login/signup screen.",
    recommendedSize: "1920 × 800 px",
    aspectRatio: "aspect-[16/7]",
    defaultUrl: "/images/buddy/hero-desktop.png",
  },
];

const TABS = [
  { id: "all", label: "All Images", icon: Layers, count: BANNER_CONFIGS.length },
  { id: "home", label: "Home Page", icon: Home, count: BANNER_CONFIGS.filter(b => b.page === "home").length },
  { id: "story", label: "Our Story", icon: BookOpen, count: BANNER_CONFIGS.filter(b => b.page === "story").length },
  { id: "shop", label: "Shop", icon: ShoppingBag, count: BANNER_CONFIGS.filter(b => b.page === "shop").length },
  { id: "category", label: "Categories", icon: Grid, count: BANNER_CONFIGS.filter(b => b.page === "category").length },
  { id: "contact", label: "Contact", icon: Phone, count: BANNER_CONFIGS.filter(b => b.page === "contact").length },
  { id: "login", label: "Login Page", icon: Lock, count: BANNER_CONFIGS.filter(b => b.page === "login").length },
];

export default function AdminBannersPage() {
  const [activeTab, setActiveTab] = useState<string>("all");
  const [images, setImages] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState<boolean>(true);
  const [saving, setSaving] = useState<boolean>(false);
  const [uploadingKey, setUploadingKey] = useState<string | null>(null);
  const [notification, setNotification] = useState<{ message: string; type: "success" | "error" } | null>(null);
  const [previewModalImg, setPreviewModalImg] = useState<{ title: string; url: string } | null>(null);

  const fileInputRefs = useRef<Record<string, HTMLInputElement | null>>({});

  useEffect(() => {
    fetchImages();
  }, []);

  const fetchImages = async () => {
    try {
      setLoading(true);
      const res = await fetch("/api/site-images");
      const data = await res.json();
      if (data.success && data.images) {
        setImages(data.images);
      }
    } catch (err) {
      console.error("Failed to load site images:", err);
      showNotification("Failed to load images from server", "error");
    } finally {
      setLoading(false);
    }
  };

  const showNotification = (message: string, type: "success" | "error" = "success") => {
    setNotification({ message, type });
    setTimeout(() => {
      setNotification(null);
    }, 4000);
  };

  const handleImageChange = (key: string, url: string) => {
    setImages(prev => ({
      ...prev,
      [key]: url,
    }));
  };

  const handleResetToDefault = (key: string, defaultUrl: string) => {
    handleImageChange(key, defaultUrl);
    showNotification(`Reset to default image`, "success");
  };

  const handleFileUpload = async (key: string, e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    // Check size (<= 8MB)
    if (file.size > 8 * 1024 * 1024) {
      showNotification("File size exceeds 8MB limit", "error");
      return;
    }

    try {
      setUploadingKey(key);
      const formData = new FormData();
      formData.append("file", file);
      formData.append("bucket", "homepage-banners");

      const res = await fetch("/api/upload", {
        method: "POST",
        body: formData,
      });

      const data = await res.json();
      if (data.success && data.url) {
        handleImageChange(key, data.url);
        showNotification("Image uploaded successfully! Remember to click 'Save Changes'", "success");
      } else {
        showNotification(data.error || "Failed to upload image", "error");
      }
    } catch (err: any) {
      console.error("Upload error:", err);
      showNotification(err.message || "Failed to upload image", "error");
    } finally {
      setUploadingKey(null);
      if (fileInputRefs.current[key]) {
        fileInputRefs.current[key]!.value = "";
      }
    }
  };

  const handleSaveAll = async () => {
    try {
      setSaving(true);
      const res = await fetch("/api/site-images", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ images }),
      });

      const data = await res.json();
      if (data.success) {
        showNotification("All banners and images saved and updated live on the website!", "success");
      } else {
        showNotification(data.error || "Failed to save images", "error");
      }
    } catch (err: any) {
      console.error("Save error:", err);
      showNotification(err.message || "Network error while saving", "error");
    } finally {
      setSaving(false);
    }
  };

  const filteredConfigs = activeTab === "all"
    ? BANNER_CONFIGS
    : BANNER_CONFIGS.filter(b => b.page === activeTab);

  return (
    <AdminShell title="Website Banners & Images">
      {/* Toast Notification */}
      {notification && (
        <div
          className={`fixed top-5 right-5 z-50 flex items-center gap-3 px-5 py-3.5 rounded-xl shadow-2xl text-white text-sm font-medium transition-all transform animate-enter ${
            notification.type === "success"
              ? "bg-[#0284C7] border border-brand-gold/40"
              : "bg-red-600 border border-red-400/40"
          }`}
        >
          {notification.type === "success" ? (
            <Check className="w-5 h-5 shrink-0" />
          ) : (
            <AlertCircle className="w-5 h-5 shrink-0" />
          )}
          <span>{notification.message}</span>
        </div>
      )}

      {/* Preview Modal */}
      {previewModalImg && (
        <div
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setPreviewModalImg(null)}
        >
          <div
            className="relative max-w-4xl w-full bg-[#111f11] border border-[#2b4d2b] rounded-2xl overflow-hidden p-4 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-3 border-b border-[#2b4d2b] mb-4">
              <h3 className="text-white font-semibold text-lg">{previewModalImg.title}</h3>
              <button
                onClick={() => setPreviewModalImg(null)}
                className="text-gray-400 hover:text-white text-sm px-3 py-1 rounded-lg bg-[#1f3a1f]"
              >
                Close
              </button>
            </div>
            <div className="relative w-full max-h-[75vh] h-[550px] bg-black/40 rounded-xl overflow-hidden flex items-center justify-center">
              <Image
                src={previewModalImg.url}
                alt={previewModalImg.title}
                fill
                unoptimized
                className="object-contain"
              />
            </div>
            <div className="mt-3 text-xs text-gray-400 truncate">
              URL: <span className="text-brand-gold">{previewModalImg.url}</span>
            </div>
          </div>
        </div>
      )}

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
        
        {/* Top Header Card */}
        <div className="bg-white rounded-2xl p-6 sm:p-8 border border-[#e2ebd8] shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div>
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#0284C7]/10 text-[#0284C7] text-xs font-bold uppercase tracking-wider mb-2">
              <Layers className="w-3.5 h-3.5" />
              <span>Dynamic Media Manager</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-bold text-[#0f240f] tracking-tight">
              Website Banners & Images
            </h1>
            <p className="text-sm text-[#4a6b4a] mt-1.5 max-w-2xl">
              Change any banner, journey chapter, founder photo, or section card across Buddy Craftwork.
              Upload a new image or paste a URL, then click <strong>&quot;Save All Changes&quot;</strong> to apply instantly.
            </p>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <button
              onClick={fetchImages}
              disabled={loading}
              title="Refresh images from database"
              className="p-2.5 rounded-xl border border-[#d2ded2] text-[#3e603e] hover:bg-[#F5F1E8] transition-colors"
            >
              <RefreshCw className={`w-5 h-5 ${loading ? "animate-spin" : ""}`} />
            </button>

            <button
              onClick={handleSaveAll}
              disabled={saving}
              className="flex items-center gap-2.5 px-6 py-3 rounded-xl bg-[#0284C7] hover:bg-[#025602] text-white font-semibold text-sm shadow-[0_4px_14px_rgba(184,29,36,0.3)] transition-all hover:shadow-[0_6px_20px_rgba(184,29,36,0.4)] disabled:opacity-50"
            >
              {saving ? (
                <>
                  <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                  <span>Saving Changes...</span>
                </>
              ) : (
                <>
                  <Save className="w-4 h-4" />
                  <span>Save All Changes</span>
                </>
              )}
            </button>
          </div>
        </div>

        {/* Tab Navigation */}
        <div className="flex items-center gap-2 overflow-x-auto pb-2 border-b border-[#d8e4d2] no-scrollbar">
          {TABS.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-medium whitespace-nowrap transition-all ${
                  active
                    ? "bg-[#0284C7] text-white shadow-sm font-semibold"
                    : "bg-white text-[#4a6b4a] hover:bg-[#ebf2e6] hover:text-[#0f240f] border border-[#e0ebd8]"
                }`}
              >
                <Icon className="w-4 h-4" />
                <span>{tab.label}</span>
                <span
                  className={`text-xs px-2 py-0.5 rounded-full ${
                    active ? "bg-white/20 text-white" : "bg-[#f0f4ec] text-[#3e603e]"
                  }`}
                >
                  {tab.count}
                </span>
              </button>
            );
          })}
        </div>

        {/* Loading Skeleton */}
        {loading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {[1, 2, 3, 4, 5, 6].map((i) => (
              <div key={i} className="bg-white rounded-2xl border border-[#e2ebd8] p-5 space-y-4 animate-pulse">
                <div className="h-4 bg-gray-200 rounded w-2/3" />
                <div className="h-44 bg-gray-100 rounded-xl" />
                <div className="h-10 bg-gray-200 rounded-xl" />
              </div>
            ))}
          </div>
        ) : (
          /* Cards Grid */
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {filteredConfigs.map((config) => {
              const currentUrl = images[config.key] || config.defaultUrl;
              const isDefault = currentUrl === config.defaultUrl;
              const isUploading = uploadingKey === config.key;

              return (
                <div
                  key={config.key}
                  className="bg-white rounded-2xl border border-[#e2ebd8] hover:border-[#bcd4b0] shadow-sm hover:shadow-md transition-all flex flex-col justify-between overflow-hidden group"
                >
                  {/* Card Header */}
                  <div className="p-5 pb-3">
                    <div className="flex items-start justify-between gap-2 mb-1.5">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-[#0284C7] bg-[#0284C7]/10 px-2.5 py-0.5 rounded-full">
                        {config.section}
                      </span>
                      <span className="text-[11px] text-[#566F56] bg-[#F5F1E8] px-2 py-0.5 rounded-md font-mono">
                        {config.recommendedSize}
                      </span>
                    </div>

                    <h3 className="text-base font-bold text-[#0f240f] group-hover:text-[#0284C7] transition-colors leading-snug">
                      {config.title}
                    </h3>
                    <p className="text-xs text-[#5a7a5a] mt-1 line-clamp-2 leading-relaxed">
                      {config.description}
                    </p>
                  </div>

                  {/* Image Preview Box */}
                  <div className="px-5 py-2">
                    <div
                      className={`relative w-full ${config.aspectRatio} max-h-[220px] rounded-xl overflow-hidden bg-[#1a2e1a] border border-[#d2ded2] group/img cursor-pointer`}
                      onClick={() => setPreviewModalImg({ title: config.title, url: currentUrl })}
                    >
                      <Image
                        src={currentUrl}
                        alt={config.title}
                        fill
                        unoptimized
                        className="object-cover transition-transform duration-300 group-hover/img:scale-105"
                      />

                      {/* Hover Overlay */}
                      <div className="absolute inset-0 bg-black/40 opacity-0 group-hover/img:opacity-100 transition-opacity flex items-center justify-center gap-2">
                        <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-black/70 text-white text-xs font-medium backdrop-blur-sm">
                          <Eye className="w-3.5 h-3.5" />
                          <span>Click to Zoom</span>
                        </span>
                      </div>

                      {/* Loading state indicator on upload */}
                      {isUploading && (
                        <div className="absolute inset-0 bg-black/75 flex flex-col items-center justify-center gap-2 text-white text-xs">
                          <div className="w-6 h-6 border-2 border-brand-gold border-t-transparent rounded-full animate-spin" />
                          <span>Uploading image...</span>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Actions & Inputs */}
                  <div className="p-5 pt-3 space-y-3 bg-[#fafbf9] border-t border-[#f0f4ec] mt-3">
                    
                    {/* URL Input */}
                    <div className="space-y-1">
                      <label className="text-[11px] font-semibold text-[#4a6b4a] uppercase tracking-wider">
                        Image URL / File Path:
                      </label>
                      <input
                        type="text"
                        value={currentUrl}
                        onChange={(e) => handleImageChange(config.key, e.target.value)}
                        placeholder="/images/... or https://..."
                        className="w-full text-xs font-mono px-3 py-2 rounded-lg bg-white border border-[#d2ded2] focus:border-[#0284C7] focus:ring-1 focus:ring-[#0284C7] text-[#0f240f] truncate outline-none transition-all"
                      />
                    </div>

                    {/* Button Controls */}
                    <div className="flex items-center gap-2 pt-1">
                      {/* Hidden File Input */}
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/jpg,image/webp"
                        ref={(el) => {
                          fileInputRefs.current[config.key] = el;
                        }}
                        onChange={(e) => handleFileUpload(config.key, e)}
                        className="hidden"
                      />

                      {/* Upload Button */}
                      <button
                        type="button"
                        onClick={() => fileInputRefs.current[config.key]?.click()}
                        disabled={isUploading}
                        className="flex-1 flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-[#0284C7] hover:bg-[#025602] text-white text-xs font-semibold shadow-sm transition-all disabled:opacity-50"
                      >
                        <Upload className="w-3.5 h-3.5" />
                        <span>{isUploading ? "Uploading..." : "Upload New Image"}</span>
                      </button>

                      {/* Reset to Default Button */}
                      {!isDefault && (
                        <button
                          type="button"
                          onClick={() => handleResetToDefault(config.key, config.defaultUrl)}
                          title="Reset to default original image"
                          className="flex items-center justify-center p-2 rounded-xl bg-white hover:bg-[#ffeded] text-[#992222] border border-[#eec2c2] hover:border-[#cc4444] transition-colors"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>

                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Bottom Action Card (Flows naturally at bottom of page; does NOT float or block cards) */}
        <div className="bg-white border border-[#e2ebd8] rounded-2xl p-5 shadow-xs flex flex-col sm:flex-row items-center justify-between gap-4 mt-6">
          <div className="flex items-center gap-3 text-[#3e603e] text-xs sm:text-sm">
            <div className="w-2.5 h-2.5 rounded-full bg-[#0284C7] shrink-0" />
            <p>
              Changes are updated live across the website when you click <strong>Save All Changes</strong>.
            </p>
          </div>

          <button
            onClick={handleSaveAll}
            disabled={saving}
            className="flex items-center gap-2 px-6 py-2.5 rounded-xl bg-[#0284C7] hover:bg-[#025602] text-white font-semibold text-xs sm:text-sm shadow-sm transition-all disabled:opacity-50 shrink-0"
          >
            {saving ? (
              <>
                <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                <span>Saving...</span>
              </>
            ) : (
              <>
                <Save className="w-4 h-4" />
                <span>Save All Changes</span>
              </>
            )}
          </button>
        </div>

      </div>
    </AdminShell>
  );
}
