import type { Metadata } from "next";
import { AdminAuthProvider } from "@/context/AdminAuthContext";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export const metadata: Metadata = {
  title: { default: "Admin — Buddy Craftwork", template: "%s | Buddy Craftwork Admin" },
  robots: { index: false, follow: false },
};

export default function AdminRootLayout({ children }: { children: React.ReactNode }) {
  return (
    <AdminAuthProvider>
      {children}
    </AdminAuthProvider>
  );
}
