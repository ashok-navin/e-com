import React, { Suspense } from "react";
import type { Metadata } from "next";
import { AnnouncementBar } from "@/components/home/AnnouncementBar";
import { Header } from "@/components/home/Header";
import { Footer } from "@/components/home/Footer";
import { getSiteImagesFromDb } from "@/lib/site-images-store";
import { LoginClient } from "./LoginClient";
import { pageMetadata } from "@/lib/i18n/page-meta";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  return pageMetadata({ title: "meta.login.title", description: "meta.login.desc", path: "/login", ogDescription: "meta.login.ogDesc" });
}

export default async function LoginPage() {
  const siteImages = await getSiteImagesFromDb();
  return (
    <div className="min-h-screen flex flex-col bg-[#faf8f3]">
      {/* Section 1: Announcement Bar */}
      <AnnouncementBar />

      {/* Section 2: Header Navigation */}
      <Header />

      {/* Main Login Experience */}
      <main className="flex-1">
        <Suspense
          fallback={
            <div className="min-h-[500px] flex items-center justify-center">
              <div className="w-8 h-8 rounded-full border-2 border-[#0284C7] border-t-transparent animate-spin" />
            </div>
          }
        >
          <LoginClient siteImages={siteImages} />
        </Suspense>
      </main>

      {/* Section 3: Footer */}
      <Footer />
    </div>
  );
}
