import React from "react";
import { getStaticPageBySlugFromDb } from "@/lib/catalog-cache";
import type { Metadata } from "next";
import { Header } from "@/components/home/Header";
import { Footer } from "@/components/home/Footer";
import { pageMetadata } from "@/lib/i18n/page-meta";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  return pageMetadata({ title: "meta.shipping.title", inheritOg: true });
}

export default async function ShippingPolicyPage() {
  const page = await getStaticPageBySlugFromDb("shipping");
  return (
    <div className="min-h-screen flex flex-col bg-[#F4FAFF]">
      <Header />
      <main className="flex-1 py-12 sm:py-16">
        <div className="max-w-3xl mx-auto px-4 sm:px-6 bg-white rounded-3xl border border-[#CFE7FA] p-6 sm:p-10 shadow-subtle">
          <h1 className="font-serif text-3xl sm:text-4xl lg:text-5xl font-bold text-[#0F2942] mb-6">
            {page?.title || "Shipping & Returns Policy"}
          </h1>
          <div className="text-sm sm:text-base text-[#66584E] leading-relaxed whitespace-pre-line">
            {page?.content}
          </div>
        </div>
      </main>
      <Footer />
    </div>
  );
}

