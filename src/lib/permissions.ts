/**
 * Admin roles and permissions (least privilege). Edge/Node safe, no I/O.
 *
 * Roles follow the Master Document (Owner / Admin / Manager / Content Editor / Order Staff).
 * AI image approval ("ai.approve") is held by Owner, Admin and Manager — confirmed by the client
 * on 2026-12-01 (Master Doc §16, "who can approve AI images"). Change ROLE_PERMISSIONS to adjust.
 */

export const ADMIN_ROLES = ["owner", "admin", "manager", "content_editor", "order_staff"] as const;
export type AdminRole = (typeof ADMIN_ROLES)[number];

export const ROLE_LABEL: Record<AdminRole, string> = {
  owner: "Owner",
  admin: "Admin",
  manager: "Catalogue Manager",
  content_editor: "Content Editor",
  order_staff: "Order Staff",
};

export type Permission =
  | "dashboard.view"
  | "orders.view"
  | "orders.manage"          // status changes, cancel, archive, payment status
  | "customers.view"         // customer contact data
  | "customers.manage"
  | "catalog.manage"         // products, categories, combos, spotlight, everyday needs
  | "inventory.manage"       // stock adjustments
  | "coupons.manage"
  | "content.manage"         // blog, pages, banners, reviews, messages, wholesale enquiries
  | "marketing.manage"       // subscribers, campaigns
  | "ai.generate"
  | "ai.approve"
  | "settings.manage"        // store settings, SMTP, shipping tiers
  | "users.manage"           // admin users & roles
  | "audit.view";

const ALL: Permission[] = [
  "dashboard.view", "orders.view", "orders.manage", "customers.view", "customers.manage",
  "catalog.manage", "inventory.manage", "coupons.manage", "content.manage", "marketing.manage",
  "ai.generate", "ai.approve", "settings.manage", "users.manage", "audit.view",
];

export const ROLE_PERMISSIONS: Record<AdminRole, Permission[]> = {
  owner: ALL,
  admin: ALL.filter((p) => p !== "users.manage"),
  manager: [
    "dashboard.view", "orders.view", "catalog.manage", "inventory.manage", "coupons.manage",
    "ai.generate", "ai.approve", "content.manage",
  ],
  content_editor: ["dashboard.view", "content.manage", "ai.generate", "marketing.manage"],
  order_staff: ["dashboard.view", "orders.view", "orders.manage", "customers.view", "inventory.manage"],
};

export function normalizeRole(raw: unknown): AdminRole {
  const v = String(raw || "").toLowerCase();
  if ((ADMIN_ROLES as readonly string[]).includes(v)) return v as AdminRole;
  if (v === "super_admin") return "owner";
  return "order_staff"; // unknown roles get the least access
}

export function hasPermission(role: AdminRole | undefined, permission: Permission): boolean {
  if (!role) return false;
  return ROLE_PERMISSIONS[role]?.includes(permission) ?? false;
}

type Rule = { prefix: string; methods?: string[]; permission: Permission; exact?: boolean };

/**
 * Admin API permission map, checked centrally in middleware. First matching rule wins.
 * Requests not listed here need any valid admin session (read-only admin data).
 */
const MUTATE = ["POST", "PUT", "PATCH", "DELETE"];
export const API_PERMISSION_RULES: Rule[] = [
  { prefix: "/api/admin/users", permission: "users.manage" },
  { prefix: "/api/admin/audit", permission: "audit.view" },
  { prefix: "/api/admin/dashboard", permission: "dashboard.view" },
  { prefix: "/api/admin/nav-counts", permission: "orders.view" },
  { prefix: "/api/admin/ai-studio/approve", permission: "ai.approve" },
  { prefix: "/api/admin/ai-studio/reject", permission: "ai.approve" },
  { prefix: "/api/admin/ai-studio/settings", methods: MUTATE, permission: "settings.manage" },
  { prefix: "/api/admin/ai-studio", methods: MUTATE, permission: "ai.generate" },
  { prefix: "/api/admin/inventory", methods: MUTATE, permission: "inventory.manage" },
  { prefix: "/api/admin/inventory", permission: "inventory.manage" },
  { prefix: "/api/orders", methods: MUTATE, permission: "orders.manage" },
  { prefix: "/api/orders", permission: "orders.view" },
  { prefix: "/api/customers", methods: MUTATE, permission: "customers.manage" },
  { prefix: "/api/customers", permission: "customers.view" },
  { prefix: "/api/admin/products-import", permission: "catalog.manage" },
  { prefix: "/api/products", methods: MUTATE, permission: "catalog.manage" },
  { prefix: "/api/categories", methods: MUTATE, permission: "catalog.manage" },
  { prefix: "/api/combos", methods: MUTATE, permission: "catalog.manage" },
  { prefix: "/api/spotlight", methods: MUTATE, permission: "catalog.manage" },
  { prefix: "/api/everyday-needs", methods: MUTATE, permission: "catalog.manage" },
  { prefix: "/api/coupons", methods: MUTATE, permission: "coupons.manage" },
  { prefix: "/api/admin/hero-slides", permission: "content.manage" },
  { prefix: "/api/admin/highlights", permission: "content.manage" },
  { prefix: "/api/pages", methods: MUTATE, permission: "content.manage" },
  { prefix: "/api/navigation", methods: MUTATE, permission: "content.manage" },
  { prefix: "/api/site-images", methods: MUTATE, permission: "content.manage" },
  { prefix: "/api/reviews", methods: MUTATE, permission: "content.manage" },
  { prefix: "/api/contact", permission: "content.manage" },
  { prefix: "/api/subscribers", permission: "marketing.manage" },
  { prefix: "/api/upload", permission: "catalog.manage" },
  { prefix: "/api/settings", methods: MUTATE, permission: "settings.manage" },
];

export function requiredApiPermission(pathname: string, method: string): Permission | null {
  const m = method.toUpperCase();
  for (const rule of API_PERMISSION_RULES) {
    const hit = rule.exact ? pathname === rule.prefix : pathname === rule.prefix || pathname.startsWith(rule.prefix + "/");
    if (hit && (!rule.methods || rule.methods.includes(m))) return rule.permission;
  }
  return null;
}

/** Admin pages → permission needed to open them (sidebar hides what a role cannot use). */
export const ADMIN_PAGE_PERMISSIONS: { prefix: string; permission: Permission }[] = [
  { prefix: "/admin/users", permission: "users.manage" },
  { prefix: "/admin/audit", permission: "audit.view" },
  { prefix: "/admin/settings", permission: "settings.manage" },
  { prefix: "/admin/orders", permission: "orders.view" },
  { prefix: "/admin/customers", permission: "customers.view" },
  { prefix: "/admin/products", permission: "catalog.manage" },
  { prefix: "/admin/categories", permission: "catalog.manage" },
  { prefix: "/admin/combos", permission: "catalog.manage" },
  { prefix: "/admin/spotlight", permission: "catalog.manage" },
  { prefix: "/admin/everyday-needs", permission: "catalog.manage" },
  { prefix: "/admin/inventory", permission: "inventory.manage" },
  { prefix: "/admin/coupons", permission: "coupons.manage" },
  { prefix: "/admin/ai-studio", permission: "ai.generate" },
  { prefix: "/admin/subscribers", permission: "marketing.manage" },
  { prefix: "/admin/pages", permission: "content.manage" },
  { prefix: "/admin/banners", permission: "content.manage" },
  { prefix: "/admin/hero-slides", permission: "content.manage" },
  { prefix: "/admin/highlights", permission: "content.manage" },
  { prefix: "/admin/reviews", permission: "content.manage" },
  { prefix: "/admin/messages", permission: "content.manage" },
];

/** Print views of an order (packing slip) are staff work: they need "orders.manage", not just "orders.view". */
const ORDER_SLIP_PAGE = /^\/admin\/orders\/[^/]+\/packing-slip\/?$/;

export function requiredPagePermission(pathname: string): Permission | null {
  if (ORDER_SLIP_PAGE.test(pathname)) return "orders.manage";
  const hit = ADMIN_PAGE_PERMISSIONS.find((r) => pathname === r.prefix || pathname.startsWith(r.prefix + "/"));
  return hit ? hit.permission : null;
}
