"use client";
import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ROLE_LABEL, ROLE_PERMISSIONS, normalizeRole, type AdminRole, type Permission } from "@/lib/permissions";

export interface AdminSessionUser {
  email: string;
  name: string;
  role: AdminRole;
  roleLabel: string;
  permissions: Permission[];
}

interface AdminAuthContextType {
  user: AdminSessionUser | null;
  loading: boolean;
  /** True when the signed-in admin's role grants the permission (UI only; the server enforces it). */
  can: (permission: Permission) => boolean;
  login: (email: string, password: string) => Promise<boolean>;
  logout: () => void;
  /** Re-reads /api/admin/auth (e.g. after the admin changed their own email). */
  refresh: () => Promise<void>;
  /** Kept for compatibility: updates the email shown in the UI. */
  updateAdminUser: (email: string) => void;
}

const AdminAuthContext = createContext<AdminAuthContextType | null>(null);

function toUser(data: any): AdminSessionUser | null {
  if (!data?.email) return null;
  const role = normalizeRole(data.role);
  return {
    email: String(data.email),
    name: String(data.name || ROLE_LABEL[role]),
    role,
    roleLabel: String(data.roleLabel || ROLE_LABEL[role]),
    permissions: Array.isArray(data.permissions) ? (data.permissions as Permission[]) : ROLE_PERMISSIONS[role],
  };
}

async function fetchSession(): Promise<AdminSessionUser | null> {
  const res = await fetch("/api/admin/auth", { cache: "no-store" });
  if (!res.ok) return null;
  const data = await res.json();
  return data?.success ? toUser(data) : null;
}

/**
 * The real admin session is an httpOnly cookie set by /api/admin/login and checked on the server
 * (middleware enforces role permissions). This context mirrors it for the UI: name, role badge,
 * and which navigation/actions to show.
 */
export const AdminAuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<AdminSessionUser | null>(null);
  const [loading, setLoading] = useState(true);
  const router = useRouter();

  useEffect(() => {
    let cancelled = false;
    fetchSession()
      .then((u) => {
        if (!cancelled) setUser(u);
      })
      .catch(() => {
        if (!cancelled) setUser(null);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const refresh = useCallback(async () => {
    try {
      setUser(await fetchSession());
    } catch {
      /* keep the current state on a network error */
    }
  }, []);

  const login = async (email: string, password: string): Promise<boolean> => {
    try {
      const res = await fetch("/api/admin/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.trim(), password }),
      });
      const data = await res.json();
      if (res.ok && data.success && data.user) {
        setUser(toUser(data.user));
        // Pick up the authoritative name/role label from the session endpoint
        fetchSession().then((u) => u && setUser(u)).catch(() => {});
        return true;
      }
      return false;
    } catch (err) {
      console.error("Admin login error:", err);
      return false;
    }
  };

  const updateAdminUser = (email: string) => {
    setUser((prev) => (prev ? { ...prev, email: email.trim() } : prev));
  };

  const logout = () => {
    setUser(null);
    fetch("/api/admin/logout", { method: "POST" }).finally(() => {
      router.push("/admin/login");
    });
  };

  const can = useCallback((permission: Permission) => !!user?.permissions.includes(permission), [user]);

  return (
    <AdminAuthContext.Provider value={{ user, loading, can, login, logout, refresh, updateAdminUser }}>
      {children}
    </AdminAuthContext.Provider>
  );
};

export const useAdminAuth = () => {
  const ctx = useContext(AdminAuthContext);
  if (!ctx) throw new Error("useAdminAuth must be inside AdminAuthProvider");
  return ctx;
};
