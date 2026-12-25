"use client";
import React, { useState, useEffect } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  LayoutDashboard,
  Package,
  Tag,
  ShoppingCart,
  Users,
  Settings,
  LogOut,
  Menu,
  X,
  MessageSquare,
  Sparkles,
  Star,
  Mail,
  Image as ImageIcon,
  GalleryHorizontal,
  Film,
  BookOpen,
  FileText,
  Globe,
  Ticket,
  Boxes,
  UserCog,
  ScrollText,
  ShieldAlert,
} from "lucide-react";
import { useAdminAuth } from "@/context/AdminAuthContext";
import { ADMIN_PAGE_PERMISSIONS, type Permission } from "@/lib/permissions";

const NAV = [
  { label: "Dashboard", icon: LayoutDashboard, href: "/admin/dashboard" },
  { label: "Orders", icon: ShoppingCart, href: "/admin/orders" },
  { label: "Customers", icon: Users, href: "/admin/customers" },
  { label: "Categories", icon: Tag, href: "/admin/categories" },
  { label: "Products & AI Studio", icon: Package, href: "/admin/products" },
  { label: "Inventory", icon: Boxes, href: "/admin/inventory" },
  { label: "Coupons", icon: Ticket, href: "/admin/coupons" },
  { label: "Signature Spotlight", icon: Sparkles, href: "/admin/spotlight" },
  { label: "Pages & Policies", icon: FileText, href: "/admin/pages" },
  { label: "Home Hero Slides", icon: GalleryHorizontal, href: "/admin/hero-slides" },
  { label: "Our Highlights", icon: Film, href: "/admin/highlights" },
  { label: "Banners & Images", icon: ImageIcon, href: "/admin/banners" },
  { label: "Reviews", icon: Star, href: "/admin/reviews" },
  { label: "Subscribers", icon: Mail, href: "/admin/subscribers" },
  { label: "Inquiries", icon: MessageSquare, href: "/admin/messages" },
  { label: "Settings", icon: Settings, href: "/admin/settings" },
  { label: "Admin users", icon: UserCog, href: "/admin/users" },
  { label: "Audit log", icon: ScrollText, href: "/admin/audit" },
];

/** Same lookup the middleware uses (src/lib/permissions.ts); the dashboard needs dashboard.view. */
function pagePermission(href: string): Permission {
  const hit = ADMIN_PAGE_PERMISSIONS.find((r) => href === r.prefix || href.startsWith(r.prefix + "/"));
  return hit ? hit.permission : "dashboard.view";
}

interface AdminShellProps {
  children: React.ReactNode;
  title?: string;
}

export const AdminShell: React.FC<AdminShellProps> = ({ children }) => {
  const pathname = usePathname();
  const router = useRouter();
  const { user, logout, loading, can } = useAdminAuth();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [denied, setDenied] = useState(false);
  // Orders still in "placed" (waiting to be confirmed). Fetched when you move between pages and when you come
  // back to the tab: one small COUNT, no polling.
  const [toConfirm, setToConfirm] = useState<number | null>(null);
  const canSeeOrders = can("orders.view");
  const signedIn = !!user;

  useEffect(() => {
    if (!signedIn || !canSeeOrders) return;
    let cancelled = false;
    const load = () => {
      fetch("/api/admin/nav-counts", { cache: "no-store" })
        .then((res) => (res.ok ? res.json() : null))
        .then((data) => {
          if (!cancelled && data?.success && typeof data.toConfirm === "number") setToConfirm(data.toConfirm);
        })
        .catch(() => {});
    };
    load();
    const onVisible = () => {
      if (document.visibilityState === "visible") load();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      cancelled = true;
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [signedIn, canSeeOrders, pathname]);

  // Middleware redirects to /admin/dashboard?denied=1 when the role cannot open a page
  useEffect(() => {
    if (pathname !== "/admin/dashboard") return;
    if (new URLSearchParams(window.location.search).get("denied") === "1") setDenied(true);
  }, [pathname]);

  useEffect(() => {
    if (!loading && !user) router.push("/admin/login");
  }, [user, loading, router]);

  const dismissDenied = () => {
    setDenied(false);
    router.replace("/admin/dashboard");
  };

  if (loading || !user) {
    return (
      <div className="min-h-screen bg-[#0F2942] flex items-center justify-center">
        <div className="w-8 h-8 border-2 border-[#38BDF8] border-t-transparent rounded-full animate-spin" role="status" aria-label="Loading" />
      </div>
    );
  }

  const nav = NAV.filter((item) => can(pagePermission(item.href)));

  return (
    // overflow-clip (not hidden): a hidden box can still be scrolled by focus/scrollIntoView, which slid
    // the whole admin shell upward and left blank space under it. Only <main> scrolls.
    <div className="h-dvh bg-[#F4FAFF] flex overflow-clip">
      {sidebarOpen && (
        <div
          className="fixed inset-0 bg-black/50 z-30 lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-40 w-60 h-dvh bg-[#0F2942] flex flex-col justify-between shrink-0 transition-transform duration-300 ${
          sidebarOpen ? "translate-x-0" : "-translate-x-full"
        } lg:translate-x-0 lg:static lg:h-dvh lg:z-auto no-scrollbar`}
      >
        <div className="flex items-center gap-3 px-5 py-4 border-b border-white/10 shrink-0">
          <a href="/admin/dashboard" className="min-w-0 flex flex-col gap-1.5" aria-label="Buddy Craftwork admin dashboard">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/brand/buddy-craftwork-logo.png" alt="Buddy Craftwork" width={350} height={236} className="h-10 w-auto bg-white/95 px-2.5 py-1 rounded-xl object-contain" />
            <span className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#38BDF8]">Admin console</span>
          </a>
          <button
            className="lg:hidden ml-auto text-[#CFC6B8] w-10 h-10 flex items-center justify-center"
            onClick={() => setSidebarOpen(false)}
            aria-label="Close menu"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <nav className="flex-1 px-3 py-4 space-y-0.5 overflow-y-auto no-scrollbar" aria-label="Admin">
          {nav.map(({ label, icon: Icon, href }) => {
            const active =
              pathname === href ||
              (href !== "/admin/dashboard" && pathname.startsWith(href));
            return (
              <div key={href}>
                <div className="flex items-center gap-1">
                  <Link
                    href={href}
                    aria-current={active ? "page" : undefined}
                    onClick={() => setSidebarOpen(false)}
                    className={`flex-1 flex items-center gap-3 px-3 py-2.5 rounded-xl text-[13px] font-medium transition-all duration-150 group ${
                      active
                        ? "bg-[#0284C7] text-white shadow-[0_2px_10px_rgba(184,29,36,0.4)]"
                        : "text-[#CFC6B8] hover:bg-white/5 hover:text-white"
                    }`}
                  >
                    <Icon
                      className={`w-4 h-4 shrink-0 ${
                        active ? "text-[#E8D399]" : "text-[#86660F] group-hover:text-[#E8D399]"
                      }`}
                    />
                    <span className="truncate">{label}</span>
                    {href === "/admin/orders" && toConfirm !== null && toConfirm > 0 && (
                      <span
                        className="ml-auto shrink-0 min-w-[20px] px-1.5 py-px rounded-full bg-[#E8D399] text-[#0F2942] text-[11px] font-bold text-center leading-[18px]"
                        title={`${toConfirm} order${toConfirm === 1 ? "" : "s"} to confirm`}
                      >
                        <span aria-hidden="true">{toConfirm > 99 ? "99+" : toConfirm}</span>
                        <span className="sr-only">{`${toConfirm} order${toConfirm === 1 ? "" : "s"} to confirm`}</span>
                      </span>
                    )}
                  </Link>
                </div>
              </div>
            );
          })}
        </nav>

        <div className="p-3 border-t border-white/10 shrink-0 bg-[#0F2942]">
          <div className="flex items-center gap-2.5 px-2.5 py-2 rounded-xl bg-white/5 border border-white/10">
            <div className="w-8 h-8 rounded-lg bg-[#0284C7] flex items-center justify-center text-white text-xs font-bold shrink-0" aria-hidden="true">
              {user.name ? user.name[0].toUpperCase() : "A"}
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-white text-xs font-bold truncate leading-tight">
                {user.name}
              </p>
              <p className="text-[#CFC6B8] text-[10px] truncate leading-tight mt-0.5" title={user.email}>
                {user.email}
              </p>
              <span className="inline-block mt-1 px-1.5 py-px rounded bg-[#38BDF8]/20 text-[#E8D399] text-[9.5px] font-bold uppercase tracking-wide">
                {user.roleLabel}
              </span>
            </div>
            <button
              onClick={logout}
              title="Sign Out"
              aria-label="Sign Out"
              className="w-9 h-9 rounded-full bg-red-500/15 hover:bg-red-500/25 text-red-400 hover:text-red-300 flex items-center justify-center transition-all shrink-0 cursor-pointer border border-red-500/25"
            >
              <LogOut className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </aside>

      <div className="flex-1 flex flex-col h-dvh min-w-0 overflow-clip">
        <div className="lg:hidden bg-white border-b border-[#CFE7FA] px-4 py-2.5 flex items-center justify-between shrink-0 z-20">
          <button
            className="w-10 h-10 flex items-center justify-center rounded-lg text-[#66584E] hover:bg-[#E8F4FD] cursor-pointer"
            onClick={() => setSidebarOpen(true)}
            aria-label="Open menu"
          >
            <Menu className="w-5 h-5" />
          </button>
          <span className="text-xs font-bold text-[#0F2942]">Buddy Craftwork Admin</span>
        </div>

        {/* relative: makes <main> the containing block for absolutely positioned content (e.g. sr-only text), so
            its scroll area clips them instead of stretching the page and scrolling the whole shell. */}
        <main className="relative flex-1 overflow-y-auto overscroll-contain p-4 sm:p-6">
          {denied && pathname === "/admin/dashboard" && (
            <div
              role="alert"
              className="mb-5 flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-amber-900"
            >
              <ShieldAlert className="w-5 h-5 shrink-0 mt-0.5" aria-hidden="true" />
              <div className="flex-1 text-sm">
                <p className="font-semibold">You don&apos;t have access to that page</p>
                <p className="text-xs mt-0.5 text-amber-800">
                  Your role ({user.roleLabel}) does not include it. Ask an Owner if you need access.
                </p>
              </div>
              <button
                type="button"
                onClick={dismissDenied}
                aria-label="Dismiss warning"
                className="w-10 h-10 -my-1 -mr-2 shrink-0 rounded-full flex items-center justify-center hover:bg-amber-100"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
          )}
          {children}
        </main>
      </div>
    </div>
  );
};
