"use client";

import React, { useState, useEffect, useRef } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Menu, X, ChevronRight, ChevronDown, ArrowRight, Leaf, Heart, User } from "lucide-react";
import {
  CategoryIcon,
  ContactIcon,
  HelpIcon,
  JournalIcon,
  ParcelIcon,
  StoryIcon,
  WholesaleIcon,
} from "@/components/icons/BrandIcons";
import { Logo } from "@/components/common/Logo";
import { useCart } from "@/context/CartContext";
import { CartCountBadge } from "@/components/ui/CartCountBadge";
import { useWishlist } from "@/hooks/useWishlist";
import { fetchPublicSettings } from "@/lib/public-settings";
import { Category } from "@/types";
import { BRAND } from "@/lib/brand-tokens";
import { useT, useLocale } from "@/lib/i18n/client";
import { localizedName } from "@/lib/i18n/content";
import type { MessageKey } from "@/lib/i18n/core";

/** Help menu: support pages customers look for */
const HELP_ITEMS = [
  { name: "nav.faq", description: "nav.faqDesc", href: "/faq", icon: HelpIcon },
  { name: "nav.shipping", description: "nav.shippingDesc", href: "/shipping", icon: ParcelIcon },
  { name: "nav.contact", description: "nav.contactDesc", href: "/contact", icon: ContactIcon },
] as const;

/** Top-level nav item: soft pill on hover, red with a dot when it is the current section */
const navItemCls = (active: boolean) =>
  `relative inline-flex items-center px-3 py-2 rounded-full text-[14px] tracking-wide font-medium transition-colors after:absolute after:left-1/2 after:-translate-x-1/2 after:bottom-0 after:w-1 after:h-1 after:rounded-full after:transition-opacity ${
    active ? "text-[#0284C7] font-semibold after:bg-[#0284C7] after:opacity-100" : "text-[#3B312B] hover:text-[#0284C7] hover:bg-[#E8F4FD] after:opacity-0"
  }`;

const SearchIcon = () => (
  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" className="w-5 h-5">
    <circle cx="11" cy="11" r="7" />
    <line x1="16.5" y1="16.5" x2="22" y2="22" />
  </svg>
);

const UserIcon = () => (
  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" className="w-5 h-5">
    <circle cx="12" cy="8" r="4" />
    <path d="M4 20c0-4 3.6-7 8-7s8 3 8 7" />
  </svg>
);

const HeartIcon = () => (
  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" className="w-5 h-5">
    <path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z" />
  </svg>
);

const BagIcon = () => (
  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" className="w-5 h-5">
    <path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z" />
    <line x1="3" y1="6" x2="21" y2="6" />
    <path d="M16 10a4 4 0 0 1-8 0" />
  </svg>
);

export const Header: React.FC = () => {
  const t = useT();
  const locale = useLocale();
  const pathname = usePathname();
  const router = useRouter();
  const { totalItems, openCart, openSearch, freeShippingThreshold } = useCart();

  const [isScrolled, setIsScrolled] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [openDropdown, setOpenDropdown] = useState<"shop" | "help" | null>(null);
  const { count: wishlistCount } = useWishlist();
  // The header heart beats when something new is saved (system status: "it worked")
  const [wishBeat, setWishBeat] = useState(0);
  const prevWish = useRef(wishlistCount);
  useEffect(() => {
    if (wishlistCount > prevWish.current) setWishBeat((b) => b + 1);
    prevWish.current = wishlistCount;
  }, [wishlistCount]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [storeName, setStoreName] = useState<string>(BRAND.name);
  const [storeEmail, setStoreEmail] = useState<string>(BRAND.supportEmail);
  const [shopTimings, setShopTimings] = useState<string>("");

  const headerRef = useRef<HTMLDivElement>(null);
  const dropdownTimerRef = useRef<NodeJS.Timeout | null>(null);
  const [headerHeight, setHeaderHeight] = useState<number | null>(null);

  useEffect(() => {
    const handleScroll = () => setIsScrolled(window.scrollY > 20);
    window.addEventListener("scroll", handleScroll, { passive: true });
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  useEffect(() => {
    fetch("/api/categories?published=true&storefront=true")
      .then((res) => res.json())
      .then((data) => {
        if (data.success && Array.isArray(data.categories)) {
          setCategories(
            data.categories.filter(
              (c: Category) => c.status !== "Unpublished" && c.menuVisible !== false
            )
          );
        }
      })
      .catch(() => {});

    fetchPublicSettings().then((s) => {
      if (s?.storeName) setStoreName(s.storeName);
      if (s?.storeEmail) setStoreEmail(s.storeEmail);
      if (s?.shopTimings) setShopTimings(s.shopTimings);
    });
  }, []);

  useEffect(() => {
    if (!headerRef.current) return;
    const updateHeight = () => {
      if (headerRef.current) setHeaderHeight(headerRef.current.offsetHeight);
    };
    updateHeight();
    const ro = new ResizeObserver(updateHeight);
    ro.observe(headerRef.current);
    window.addEventListener("resize", updateHeight);
    return () => {
      ro.disconnect();
      window.removeEventListener("resize", updateHeight);
    };
  }, []);

  const openMenu = (menu: "shop" | "help") => {
    if (dropdownTimerRef.current) clearTimeout(dropdownTimerRef.current);
    setOpenDropdown(menu);
  };

  const scheduleCloseMenu = () => {
    if (dropdownTimerRef.current) clearTimeout(dropdownTimerRef.current);
    dropdownTimerRef.current = setTimeout(() => setOpenDropdown(null), 150);
  };

  const goToAccount = () => {
    try {
      const saved = typeof window !== "undefined" ? localStorage.getItem("drbeepys_user") : null;
      router.push(saved ? "/account" : "/login");
    } catch {
      router.push("/login");
    }
  };

  const parentCategories = categories.filter((c) => !c.parentId);
  const subCategories = categories.filter((c) => Boolean(c.parentId));

  return (
    <>
      <div ref={headerRef} className="fixed top-0 left-0 right-0 z-40 w-full bg-[#F4FAFF]/95 backdrop-blur-xl lg:bg-transparent lg:backdrop-blur-none">
        {/* Top Announcement Strip (rounded pill on mobile, full-width bar on desktop) */}
        <div className="mx-3 mt-2 rounded-full bg-[#063954] text-white text-xs py-2 px-4 shadow-sm lg:mx-0 lg:mt-0 lg:rounded-none lg:bg-[#0F2942] lg:text-[#F4FAFF] lg:py-2 lg:border-b lg:border-[#38BDF8]/25 overflow-hidden">
          <div className="max-w-7xl mx-auto flex items-center justify-center">
            <div className="flex items-center gap-2 text-xs font-medium tracking-wide">
              <span aria-hidden="true" className="text-sm leading-none">🎁</span>
              {freeShippingThreshold ? (
                <>
                  <span>{t("announce.freeShip", { amount: freeShippingThreshold })}</span>
                  <span className="text-[#38BDF8]/50 hidden lg:inline">•</span>
                  <span className="hidden lg:inline text-[#BAE6FD]">{t("announce.intro")}</span>
                </>
              ) : (
                <span>{t("announce.intro")}</span>
              )}
              <svg
                aria-hidden="true"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                className="w-4 h-4 text-[#BAE6FD] shrink-0 lg:hidden"
              >
                <path d="M4 12h12" />
                <path d="M8 7l5 3" />
                <path d="M8 17l5-3" />
              </svg>
            </div>
          </div>
        </div>

        {/* Main Navbar */}
        <header
          className={`transition-all duration-300 ${
            isScrolled
              ? "bg-transparent lg:bg-[#F4FAFF]/95 lg:backdrop-blur-xl lg:shadow-[0_6px_32px_-8px_rgba(15,41,66,0.12)] lg:border-b lg:border-[#CFE7FA] py-2 sm:py-2.5"
              : "bg-transparent lg:bg-[#F4FAFF] lg:border-b lg:border-[#CFE7FA] py-2.5 sm:py-3"
          }`}
        >
          <div className="max-w-[1320px] mx-auto px-3 sm:px-8 lg:px-12">
            {/* Desktop: 3 columns; Mobile: hamburger left, centered logo, search + cart right */}
            <div className="flex lg:grid lg:grid-cols-[1fr_auto_1fr] items-center justify-between gap-2 sm:gap-4 relative min-h-[56px] lg:min-h-[48px]">
              {/* Left: Mobile circular hamburger & Desktop Logo */}
              <div className="flex items-center gap-1.5 sm:gap-3 flex-shrink-0 z-10 lg:justify-self-start">
                <button
                  onClick={() => setMobileMenuOpen(true)}
                  className="w-11 h-11 rounded-full bg-white border border-[#E0F2FE] shadow-sm text-[#0F2942] hover:bg-[#E8F4FD] transition-colors lg:hidden flex items-center justify-center cursor-pointer shrink-0"
                  aria-label={t("nav.menuOpen")}
                >
                  <Menu className="w-5 h-5" />
                </button>
                <div className="hidden lg:block">
                  <Logo variant="dark" size="md" brandName={storeName} />
                </div>
              </div>

              {/* Mobile Centered Logo */}
              <div className="lg:hidden absolute left-1/2 -translate-x-1/2 z-10">
                <Logo variant="dark" size="lg" brandName={storeName} />
              </div>

              {/* Center: Desktop Navigation */}
              <nav className="hidden lg:flex items-center gap-1 xl:gap-2 z-10" aria-label={t("nav.primary")}>
                {/* Shop mega-menu */}
                <div className="relative" onMouseEnter={() => openMenu("shop")} onMouseLeave={scheduleCloseMenu}>
                  <Link
                    href="/shop"
                    aria-expanded={openDropdown === "shop"}
                    onFocus={() => openMenu("shop")}
                    className={`${navItemCls(pathname.startsWith("/shop"))} gap-1`}
                  >
                    <span>{t("nav.shop")}</span>
                    <ChevronDown className={`w-3.5 h-3.5 transition-transform duration-200 ${openDropdown === "shop" ? "rotate-180" : ""}`} aria-hidden="true" />
                  </Link>

                  <div
                    className={`absolute left-1/2 -translate-x-1/2 top-full pt-3 transition-all duration-200 ${
                      openDropdown === "shop" ? "opacity-100 translate-y-0 pointer-events-auto" : "opacity-0 -translate-y-2 pointer-events-none"
                    }`}
                  >
                    <div className="w-[640px] max-h-[calc(100vh-8.5rem)] overflow-y-auto overscroll-contain bg-white rounded-3xl border border-[#CFE7FA] shadow-[0_28px_60px_-18px_rgba(30,25,22,0.28)]">
                      <div className="flex items-end justify-between px-6 pt-5 pb-4">
                        <div>
                          <p className="text-xs font-accent uppercase text-[#86660F]">{t("nav.collections")}</p>
                          <p className="font-serif text-lg font-bold text-[#0F2942]">{t("nav.shopByCategory")}</p>
                        </div>
                        <div className="flex items-center gap-4">
                          <Link href="/category" onClick={() => setOpenDropdown(null)} className="text-xs font-semibold text-[#7A5F14] hover:text-[#0284C7] transition-colors">
                            {t("nav.allCategories")}
                          </Link>
                          <Link href="/shop" onClick={() => setOpenDropdown(null)} className="group inline-flex items-center gap-1.5 text-xs font-semibold text-[#0284C7]">
                            {t("nav.allProducts")} <ArrowRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
                          </Link>
                        </div>
                      </div>
                      <div className="grid grid-cols-2 gap-1 px-3 pb-3">
                        {parentCategories.map((cat) => {
                          const children = subCategories.filter((s) => s.parentId === cat.id);
                          return (
                            <div key={cat.id} className="rounded-2xl p-1 hover:bg-[#F4FAFF] transition-colors">
                              <Link
                                href={`/category/${cat.slug}`}
                                onClick={() => setOpenDropdown(null)}
                                className="group flex items-center gap-3 rounded-xl p-2 outline-none focus-visible:ring-2 focus-visible:ring-[#0284C7]/40"
                              >
                                <span className="w-11 h-11 rounded-2xl bg-[#F0F9FF] border border-[#38BDF8]/25 text-[#7A5F14] flex items-center justify-center shrink-0 transition-all duration-300 group-hover:bg-[#0F2942] group-hover:text-[#E8D399] group-hover:border-[#0F2942] group-hover:-rotate-3">
                                  <CategoryIcon slug={cat.slug} name={cat.name} className="w-6 h-6" />
                                </span>
                                <span className="min-w-0 flex-1">
                                  <span className="block text-sm font-semibold text-[#0F2942] group-hover:text-[#0284C7] transition-colors truncate">{localizedName(cat, locale)}</span>
                                  {cat.itemCount > 0 && (
                                    <span className="block text-xs text-[#6F6256] tabular-nums">
                                      {cat.itemCount} {cat.itemCount === 1 ? t("nav.product") : t("nav.products")}
                                    </span>
                                  )}
                                </span>
                              </Link>
                              {children.length > 0 && (
                                <div className="flex flex-wrap gap-1 pl-16 pr-2 pb-1.5 -mt-0.5">
                                  {children.map((sub) => (
                                    <Link
                                      key={sub.id}
                                      href={`/category/${sub.slug}`}
                                      onClick={() => setOpenDropdown(null)}
                                      className="text-xs font-medium text-[#7A5F14] px-2 py-0.5 rounded-full bg-[#F0F9FF] hover:bg-[#0284C7] hover:text-white transition-colors"
                                    >
                                      {localizedName(sub, locale)}
                                    </Link>
                                  ))}
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Categories page */}
                <Link href="/category" className={navItemCls(pathname.startsWith("/category"))}>
                  <span>{t("nav.categories")}</span>
                </Link>

                <Link href="/about" className={navItemCls(pathname.startsWith("/about"))}>
                  <span>About</span>
                </Link>

                <Link href="/contact" className={navItemCls(pathname.startsWith("/contact"))}>
                  <span>Contact</span>
                </Link>

                {/* Help dropdown */}
                <div className="relative" onMouseEnter={() => openMenu("help")} onMouseLeave={scheduleCloseMenu}>
                  <button
                    type="button"
                    aria-expanded={openDropdown === "help"}
                    aria-haspopup="true"
                    onClick={() => setOpenDropdown(openDropdown === "help" ? null : "help")}
                    className={`${navItemCls(HELP_ITEMS.some((i) => pathname.startsWith(i.href)))} gap-1 cursor-pointer`}
                  >
                    <span>{t("nav.help")}</span>
                    <ChevronDown className={`w-3.5 h-3.5 transition-transform duration-200 ${openDropdown === "help" ? "rotate-180" : ""}`} aria-hidden="true" />
                  </button>
                  <div
                    className={`absolute right-0 top-full pt-3 transition-all duration-200 ${
                      openDropdown === "help" ? "opacity-100 translate-y-0 pointer-events-auto" : "opacity-0 -translate-y-2 pointer-events-none"
                    }`}
                  >
                    <div className="w-[320px] bg-white rounded-3xl border border-[#CFE7FA] shadow-[0_28px_60px_-18px_rgba(30,25,22,0.28)] p-2.5">
                      {HELP_ITEMS.map((item) => {
                        const Icon = item.icon;
                        const active = pathname.startsWith(item.href);
                        return (
                          <Link
                            key={item.href}
                            href={item.href}
                            onClick={() => setOpenDropdown(null)}
                            className={`group flex items-center gap-3 p-2.5 rounded-2xl transition-colors ${active ? "bg-[#E0F2FE]" : "hover:bg-[#F4FAFF]"}`}
                          >
                            <span className="w-10 h-10 rounded-xl bg-[#E0F2FE] text-[#0284C7] flex items-center justify-center shrink-0 transition-colors group-hover:bg-[#0284C7] group-hover:text-white">
                              <Icon className="w-5 h-5" />
                            </span>
                            <span>
                              <span className="block text-sm font-semibold text-[#0F2942]">{t(item.name)}</span>
                              <span className="block text-xs text-[#66584E] leading-snug">{t(item.description)}</span>
                            </span>
                          </Link>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </nav>

              {/* Right: Action Icons */}
              <div className="flex items-center gap-1.5 sm:gap-2 flex-shrink-0 z-10 lg:justify-self-end">
                <button
                  id="header-search-btn"
                  onClick={openSearch}
                  aria-label={t("nav.search")}
                  className="group relative flex items-center justify-center w-11 h-11 rounded-full border border-[#BAE6FD] lg:border-[#CFE7FA] bg-[#E0F2FE] lg:bg-white hover:border-[#0284C7] hover:bg-[#BAE6FD] lg:hover:bg-[#E0F2FE] text-[#0F2942] lg:text-[#66584E] hover:text-[#0284C7] transition-all duration-200 cursor-pointer shrink-0 shadow-sm before:absolute before:-inset-0.5 before:content-['']"
                >
                  <SearchIcon />
                </button>

                <Link
                  id="header-wishlist-btn"
                  href="/wishlist"
                  prefetch={true}
                  aria-label={t("nav.wishlistCount", { count: wishlistCount })}
                  className={`group relative hidden sm:flex items-center justify-center w-10 h-10 sm:w-11 sm:h-11 rounded-full border transition-all duration-200 cursor-pointer shrink-0 shadow-2xs ${
                    pathname === "/wishlist"
                      ? "border-[#0284C7] bg-[#E0F2FE] text-[#0284C7]"
                      : "border-[#CFE7FA] bg-white hover:border-[#0284C7] hover:bg-[#E0F2FE] text-[#66584E] hover:text-[#0284C7]"
                  }`}
                >
                  <span key={wishBeat} className={`flex ${wishBeat ? "wish-beat" : ""}`}>
                    <HeartIcon />
                  </span>
                  {wishlistCount > 0 && (
                    <span className="absolute -top-1 -right-1 flex items-center justify-center min-w-[18px] h-[18px] bg-[#0284C7] text-white rounded-full text-xs font-bold px-1 shadow-sm">
                      {wishlistCount}
                    </span>
                  )}
                </Link>

                <button
                  id="header-account-btn"
                  onClick={goToAccount}
                  aria-label={t("nav.loginOrAccount")}
                  className="group hidden sm:flex items-center justify-center w-10 h-10 sm:w-11 sm:h-11 rounded-full border border-[#CFE7FA] bg-white hover:border-[#0284C7] hover:bg-[#E0F2FE] text-[#66584E] hover:text-[#0284C7] transition-all duration-200 cursor-pointer shrink-0 shadow-2xs"
                >
                  <UserIcon />
                </button>

                <button
                  id="header-cart-btn"
                  onClick={openCart}
                  aria-label={totalItems > 0 ? t("nav.openCartN", { count: totalItems }) : t("nav.openCart")}
                  className="group relative flex items-center justify-center gap-1.5 sm:gap-2 w-11 h-11 lg:w-auto lg:px-4 rounded-full bg-white lg:bg-[#0284C7] border border-[#E0F2FE] lg:border-0 hover:bg-[#E8F4FD] lg:hover:bg-[#0369A1] text-[#0F2942] lg:text-white transition-all duration-200 shadow-sm lg:shadow-[0_4px_14px_rgba(2,132,199,0.3)] cursor-pointer shrink-0"
                >
                  <BagIcon />
                  <span className="text-sm font-semibold leading-none hidden lg:inline">{t("nav.cart")}</span>
                  <span className="lg:hidden absolute -top-1 -right-1 flex items-center justify-center min-w-[18px] h-[18px] bg-[#063954] text-white rounded-full text-[11px] font-bold px-1 shadow-sm tabular-nums">
                    {totalItems}
                  </span>
                  <span className="hidden lg:inline-flex">
                    <CartCountBadge variant="inline" />
                  </span>
                </button>
              </div>
            </div>
          </div>
        </header>
      </div>

      {/* Fixed Header Spacer */}
      <div
        style={{ height: headerHeight ? `${headerHeight}px` : undefined }}
        className="w-full shrink-0 h-[88px] sm:h-[104px]"
        aria-hidden="true"
      />

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-[60] lg:hidden" role="dialog" aria-modal="true">
          <div
            className="fixed inset-0 bg-black/45 backdrop-blur-sm drawer-scrim"
            onClick={() => setMobileMenuOpen(false)}
          />

          <div className="drawer-panel fixed inset-y-0 left-0 max-w-[340px] w-[88vw] bg-[#F4FAFF] shadow-2xl z-[60] flex flex-col p-5 overflow-y-auto">
            <div className="flex items-center justify-between pb-4 border-b border-[#CFE7FA]">
              <Logo variant="dark" size="sm" brandName={storeName} />
              <button
                onClick={() => setMobileMenuOpen(false)}
                className="w-10 h-10 rounded-xl text-[#66584E] hover:text-[#0F2942] hover:bg-[#E8F4FD] flex items-center justify-center cursor-pointer"
                aria-label={t("nav.menuClose")}
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <nav className="mt-4 flex-1 flex flex-col gap-5" aria-label={t("nav.mobile")}>
              {/* Quick actions */}
              <div className="grid grid-cols-2 gap-2 drawer-item" style={{ animationDelay: "40ms" }}>
                <Link
                  href="/wishlist"
                  onClick={() => setMobileMenuOpen(false)}
                  className="group flex items-center gap-2.5 px-3 py-3 rounded-2xl bg-white border border-[#CFE7FA] text-sm font-medium text-[#0F2942]"
                >
                  <Heart className="w-[18px] h-[18px] text-[#0284C7]" aria-hidden="true" />
                  <span>{t("nav.wishlist")}</span>
                  {wishlistCount > 0 && (
                    <span className="ml-auto min-w-[20px] h-5 px-1.5 rounded-full bg-[#0284C7] text-white text-xs font-bold flex items-center justify-center tabular-nums">
                      {wishlistCount}
                    </span>
                  )}
                </Link>
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    goToAccount();
                  }}
                  className="flex items-center gap-2.5 px-3 py-3 rounded-2xl bg-white border border-[#CFE7FA] text-sm font-medium text-[#0F2942] cursor-pointer"
                >
                  <User className="w-[18px] h-[18px] text-[#0284C7]" aria-hidden="true" />
                  <span>{t("nav.account")}</span>
                </button>
              </div>

              {/* Categories */}
              <section className="drawer-item" style={{ animationDelay: "90ms" }} aria-labelledby="drawer-shop">
                <div className="flex items-center justify-between mb-2 px-1">
                  <p id="drawer-shop" className="text-xs font-accent uppercase text-[#86660F]">{t("nav.shopByCategory")}</p>
                  <div className="flex items-center gap-3">
                    <Link href="/category" onClick={() => setMobileMenuOpen(false)} className="text-xs font-semibold text-[#0284C7]">
                      {t("nav.allCategories")}
                    </Link>
                    <Link href="/shop" onClick={() => setMobileMenuOpen(false)} className="text-xs font-semibold text-[#0284C7]">
                      {t("nav.allProducts")}
                    </Link>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  {parentCategories.map((c) => {
                    const subs = subCategories.filter((s) => s.parentId === c.id);
                    return (
                      <div
                        key={c.id}
                        className={`flex flex-col gap-2 p-3 rounded-2xl border transition-colors ${
                          pathname === `/category/${c.slug}` ? "bg-[#E0F2FE] border-[#0284C7]/40" : "bg-white border-[#CFE7FA]"
                        }`}
                      >
                        <Link
                          href={`/category/${c.slug}`}
                          onClick={() => setMobileMenuOpen(false)}
                          className="group flex flex-col gap-2"
                        >
                          <span className="w-9 h-9 rounded-xl bg-[#F0F9FF] text-[#7A5F14] flex items-center justify-center">
                            <CategoryIcon slug={c.slug} name={c.name} className="w-5 h-5" />
                          </span>
                          <span className="text-sm font-semibold text-[#0F2942] leading-tight line-clamp-2">{localizedName(c, locale)}</span>
                        </Link>
                        {subs.length > 0 && (
                          <div className="flex flex-col gap-1 border-t border-[#CFE7FA] pt-2">
                            {subs.map((s) => (
                              <Link
                                key={s.id}
                                href={`/category/${s.slug}`}
                                onClick={() => setMobileMenuOpen(false)}
                                className="text-xs font-medium text-stone-600 hover:text-[#0284C7] leading-tight line-clamp-2"
                              >
                                <span aria-hidden="true">↳ </span>
                                {s.name}
                              </Link>
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </section>

              {/* Brand and help */}
              <div className="drawer-item flex flex-col" style={{ animationDelay: "190ms" }}>
                {([
                  { name: "footer.about_us", href: "/about", icon: StoryIcon },
                  ...HELP_ITEMS,
                ] as ReadonlyArray<{ name: MessageKey; href: string; icon: React.ElementType<{ className?: string }> }>).map((item) => {
                  const Icon = item.icon;
                  const active = pathname.startsWith(item.href);
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      onClick={() => setMobileMenuOpen(false)}
                      className={`group flex items-center gap-3 px-2 py-2.5 rounded-xl text-sm font-medium ${active ? "text-[#0284C7]" : "text-[#0F2942]"}`}
                    >
                      <Icon className={`w-5 h-5 ${active ? "text-[#0284C7]" : "text-[#7A5F14]"}`} />
                      <span>{t(item.name)}</span>
                      <ChevronRight className="ml-auto w-4 h-4 text-[#B5A898]" aria-hidden="true" />
                    </Link>
                  );
                })}
              </div>
            </nav>

            <div className="pt-4 border-t border-[#CFE7FA] text-xs text-[#66584E]">
              <p className="font-semibold text-[#0F2942] mb-1">{t("nav.support")}</p>
              {shopTimings && <p>{shopTimings}</p>}
              {storeEmail && <p className="mt-1">{storeEmail}</p>}
            </div>
          </div>
        </div>
      )}
    </>
  );
};
