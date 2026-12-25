"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Home, LayoutGrid, ShoppingBag, Heart, User } from "lucide-react";
import { useWishlist } from "@/hooks/useWishlist";
import { useT } from "@/lib/i18n/client";

type NavItem = {
  href: string;
  label: string;
  icon: React.ElementType;
  active: boolean;
  badge?: number;
};

export const MobileBottomBar: React.FC = () => {
  const t = useT();
  const pathname = usePathname() || "";
  const { count: wishlistCount } = useWishlist();

  // Hide on admin routes (after all hooks, so hook order never changes between renders)
  if (pathname.startsWith("/admin")) {
    return null;
  }

  const items: NavItem[] = [
    { href: "/", label: t("mb.home"), icon: Home, active: pathname === "/" },
    {
      href: "/category",
      label: t("nav.categories"),
      icon: LayoutGrid,
      active: pathname.startsWith("/category") || pathname.startsWith("/categories"),
    },
    { href: "/shop", label: t("nav.shop"), icon: ShoppingBag, active: pathname === "/shop" || pathname.startsWith("/product/") },
    { href: "/wishlist", label: t("nav.wishlist"), icon: Heart, active: pathname === "/wishlist", badge: wishlistCount },
    { href: "/account", label: t("nav.account"), icon: User, active: pathname.startsWith("/account") || pathname.startsWith("/login") },
  ];

  return (
    <>
      {/* Fixed mobile bottom navigation (hidden on desktop lg+). Height = --mobile-nav-h (64 px + safe area). */}
      <nav
        aria-label={t("nav.mobile")}
        className="lg:hidden fixed bottom-0 left-0 right-0 z-40 h-[var(--mobile-nav-h)] pb-[env(safe-area-inset-bottom)] bg-white/95 backdrop-blur-md border-t border-stone-200/90 shadow-[0_-4px_24px_rgba(0,0,0,0.08)]"
      >
        <ul className="max-w-md mx-auto h-16 px-1 grid grid-cols-5 items-stretch">
          {items.map(({ href, label, icon: Icon, active, badge }) => (
            <li key={href} className="flex">
              <Link
                href={href}
                aria-current={active ? "page" : undefined}
                aria-label={badge ? t("mb.savedAria", { label, n: badge }) : undefined}
                className={`relative flex-1 min-w-[44px] min-h-[44px] flex flex-col items-center justify-center rounded-xl transition-colors duration-fast ease-standard group ${
                  active ? "text-[#0284C7]" : "text-stone-500 [@media(hover:hover)]:hover:text-stone-900"
                }`}
              >
                {/* Active indicator: a short bar that scales in under the top edge */}
                <span
                  aria-hidden="true"
                  className={`absolute top-0 left-1/2 -translate-x-1/2 h-0.5 w-8 rounded-full bg-[#0284C7] origin-center transition-transform duration-base ease-standard ${
                    active ? "scale-x-100" : "scale-x-0"
                  }`}
                />
                <span className="relative">
                  <Icon
                    aria-hidden="true"
                    className={`w-5 h-5 transition-transform duration-fast ease-standard group-active:scale-90 ${
                      active ? "stroke-[2.4]" : "stroke-[1.7]"
                    } ${active && href === "/wishlist" ? "fill-[#0284C7]" : ""}`}
                  />
                  {badge ? (
                    <span
                      aria-hidden="true"
                      className="absolute -top-1.5 -right-2.5 min-w-[17px] h-[17px] px-1 rounded-full bg-[#0284C7] text-white text-xs font-black flex items-center justify-center shadow-xs tabular-nums"
                    >
                      {badge > 9 ? "9+" : badge}
                    </span>
                  ) : null}
                </span>
                <span className={`text-xs mt-1 tracking-tight ${active ? "font-bold" : "font-medium"}`}>{label}</span>
              </Link>
            </li>
          ))}
        </ul>
      </nav>

      {/* Spacer on mobile so content/footer is never obscured by the fixed bottom bar */}
      <div className="lg:hidden h-[var(--mobile-nav-h)] w-full pointer-events-none" aria-hidden="true" />
    </>
  );
};
