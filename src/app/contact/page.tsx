import { getSiteImagesFromDb } from "@/lib/catalog-cache";
import React from "react";
import type { Metadata } from "next";
import { AnnouncementBar } from "@/components/home/AnnouncementBar";
import { Header } from "@/components/home/Header";
import { Footer } from "@/components/home/Footer";
import { ContactClient } from "./ContactClient";
import { pageMetadata } from "@/lib/i18n/page-meta";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  return pageMetadata({ title: "footer.contactUs", description: "meta.contact.desc", path: "/contact", inheritOg: true });
}

export default async function ContactPage() {
  const siteImages = await getSiteImagesFromDb();
  return (
    <div className="min-h-screen flex flex-col bg-[#F4FAFF]">
      <AnnouncementBar />
      <Header />
      <main className="flex-1">
        <ContactClient siteImages={siteImages} />
      </main>
      <Footer />
    </div>
  );
}
