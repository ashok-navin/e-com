import { getSiteImagesFromDb } from "@/lib/catalog-cache";
import React from "react";
import type { Metadata } from "next";
import { AnnouncementBar } from "@/components/home/AnnouncementBar";
import { Header } from "@/components/home/Header";
import { Footer } from "@/components/home/Footer";
import { OurStoryClient } from "./OurStoryClient";
import { pageMetadata } from "@/lib/i18n/page-meta";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  return pageMetadata({ title: "footer.about_us", description: "meta.about.desc", path: "/about", inheritOg: true });
}

export default async function AboutPage() {
  const siteImages = await getSiteImagesFromDb();
  return (
    <div className="min-h-screen flex flex-col bg-[#F4FAFF]">
      <AnnouncementBar />
      <Header />
      <main className="flex-1">
        <OurStoryClient siteImages={siteImages} />
      </main>
      <Footer />
    </div>
  );
}
