import type { Metadata } from "next";

export const metadata: Metadata = { title: "Signature Spotlight" };

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
