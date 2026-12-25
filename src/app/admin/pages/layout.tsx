import type { Metadata } from "next";

export const metadata: Metadata = { title: "Pages and policies" };

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
