import React from "react";
import type { Metadata } from "next";
import { getStaticPageBySlugFromDb } from "@/lib/catalog-cache";
import { pageMetadata } from "@/lib/i18n/page-meta";
import { Header } from "@/components/home/Header";
import { Footer } from "@/components/home/Footer";
import { getT } from "@/lib/i18n/server";
import { FaqClient } from "./FaqClient";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  return pageMetadata({ title: "meta.faq.title", description: "meta.faq.desc", path: "/faq", inheritOg: true });
}

export default async function FaqPage() {
  const t = await getT();
  const page = await getStaticPageBySlugFromDb("faq").catch(() => null);
  const faqs = (page?.faqs || [])
    .filter((f) => f && f.question?.trim() && f.answer?.trim())
    .map((f) => ({ question: f.question.trim(), answer: f.answer.trim() }));

  // Rich results for search engines (only real questions from the admin)
  const jsonLd =
    faqs.length > 0
      ? {
          "@context": "https://schema.org",
          "@type": "FAQPage",
          mainEntity: faqs.map((f) => ({ "@type": "Question", name: f.question, acceptedAnswer: { "@type": "Answer", text: f.answer } })),
        }
      : null;

  return (
    <div className="min-h-screen flex flex-col bg-[#F4FAFF]">
      <Header />
      <main className="flex-1">
        {jsonLd && (
          <script
            type="application/ld+json"
            // JSON.stringify output with "<" escaped cannot break out of the script tag
            dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }}
          />
        )}
        <FaqClient title={page?.title || t("faq.defaultTitle")} intro={page?.content || ""} faqs={faqs} />
      </main>
      <Footer />
    </div>
  );
}
