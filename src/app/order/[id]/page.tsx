import React from "react";
import type { Metadata } from "next";
import { AnnouncementBar } from "@/components/home/AnnouncementBar";
import { Header } from "@/components/home/Header";
import { Footer } from "@/components/home/Footer";
import { getT } from "@/lib/i18n/server";
import { OrderPageClient } from "./OrderPageClient";

export const dynamic = "force-dynamic";

interface OrderPageProps {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ t?: string | string[] }>;
}

function cleanId(raw: string): string {
  let value = raw || "";
  try {
    value = decodeURIComponent(value);
  } catch {
    // malformed escape: use as-is (the API answers "not found")
  }
  return value.trim().slice(0, 60);
}

export async function generateMetadata({ params }: OrderPageProps): Promise<Metadata> {
  const { id } = await params;
  const t = await getT();
  return {
    title: t("ord.orderN", { id: cleanId(id) }),
    description: t("meta.order.desc"),
    // Private, token-protected page: keep it out of search results and link previews
    robots: { index: false, follow: false },
    referrer: "no-referrer",
  };
}

/** Customer order page: status timeline, items, totals and delivery address. Data loads on the client. */
export default async function OrderPage({ params, searchParams }: OrderPageProps) {
  const { id } = await params;
  const { t } = await searchParams;
  const token = typeof t === "string" ? t : Array.isArray(t) ? t[0] || "" : "";
  return (
    <div className="min-h-screen flex flex-col bg-[#faf8f3]">
      <AnnouncementBar />
      <Header />
      <main className="flex-1">
        <OrderPageClient id={cleanId(id)} token={token} />
      </main>
      <Footer />
    </div>
  );
}
