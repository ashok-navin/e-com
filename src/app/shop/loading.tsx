import React from "react";
import { AnnouncementBar } from "@/components/home/AnnouncementBar";
import { Header } from "@/components/home/Header";
import { Skeleton } from "@/components/ui/Feedback";
import { getT } from "@/lib/i18n/server";

/** Shop route skeleton: same hero height, sidebar width and card grid as ShopClient, so nothing shifts. */
export default async function ShopLoading() {
  const t = await getT();
  return (
    <div className="min-h-screen flex flex-col bg-[#faf8f3]">
      <AnnouncementBar />
      <Header />
      <main className="flex-1" aria-busy="true" aria-label={t("rt.loadingProducts")}>
        <div className="w-full min-h-[460px] sm:min-h-[520px] lg:h-[560px] bg-stone-800 border-b border-[#e8e4d8]" />
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10">
          <Skeleton className="h-4 w-28 mb-6 rounded-md" />
          <div className="flex flex-col lg:flex-row items-start gap-7">
            <div className="hidden lg:block w-64 xl:w-72 shrink-0">
              <div className="bg-white rounded-3xl p-5 border border-stone-200/80 space-y-4">
                <Skeleton className="h-5 w-32 rounded-md" />
                {[0, 1, 2, 3, 4].map((i) => (
                  <Skeleton key={i} className="h-11 rounded-lg" />
                ))}
              </div>
            </div>
            <div className="flex-1 min-w-0 w-full">
              <div className="flex items-center justify-between gap-3 mb-4">
                <Skeleton className="h-7 w-40 rounded-md" />
                <Skeleton className="h-11 w-44 rounded-xl" />
              </div>
              <ProductGridSkeleton count={8} className="grid grid-cols-1 min-[420px]:grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-3.5 sm:gap-5" />
            </div>
          </div>
        </div>
        <span className="sr-only" role="status">
          {t("rt.loadingProducts")}
        </span>
      </main>
    </div>
  );
}

function ProductGridSkeleton({ count, className }: { count: number; className: string }) {
  return (
    <div className={className} aria-hidden="true">
      {Array.from({ length: count }).map((_, i) => (
        <div key={i} className="bg-white rounded-2xl border border-[#CFE7FA] overflow-hidden flex flex-col">
          <Skeleton className="aspect-[4/3] w-full !rounded-none" />
          <div className="p-3 sm:p-4 space-y-2">
            <Skeleton className="h-2.5 w-16 rounded" />
            <Skeleton className="h-4 w-4/5 rounded-md" />
            <Skeleton className="h-3 w-12 rounded" />
            <Skeleton className="h-5 w-16 rounded-md !mt-3" />
            <Skeleton className="h-11 w-full !mt-3 rounded-xl" />
          </div>
        </div>
      ))}
    </div>
  );
}
