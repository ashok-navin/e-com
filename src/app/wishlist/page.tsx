import React from "react";
import type { Metadata } from "next";
import { AnnouncementBar } from "@/components/home/AnnouncementBar";
import { Header } from "@/components/home/Header";
import { Footer } from "@/components/home/Footer";
import { WishlistClient } from "./WishlistClient";
import { pageMetadata } from "@/lib/i18n/page-meta";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  return pageMetadata({ title: "meta.wishlist.title", description: "meta.wishlist.desc", inheritOg: true });
}

export default function WishlistPage() {
  return (
    <div className="min-h-screen flex flex-col bg-[#faf9f5]">
      <AnnouncementBar />
      <Header />
      <main className="flex-1">
        <WishlistClient />
      </main>
      <Footer />
    </div>
  );
}
