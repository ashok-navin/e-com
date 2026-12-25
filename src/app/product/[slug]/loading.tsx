import React from "react";
import { AnnouncementBar } from "@/components/home/AnnouncementBar";
import { Header } from "@/components/home/Header";
import { Skeleton } from "@/components/ui/Feedback";
import { getT } from "@/lib/i18n/server";

/** Product route skeleton: gallery (4:3 + thumbnails) and info column in the same 12-col split as the real page. */
export default async function ProductLoading() {
  const t = await getT();
  return (
    <div className="min-h-screen flex flex-col bg-[#F4FAFF]">
      <AnnouncementBar />
      <Header />
      <main className="flex-1 py-10 sm:py-14" aria-busy="true" aria-label={t("rt.loadingProduct")}>
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <Skeleton className="h-4 w-64 max-w-full mb-6 rounded-md" />

          <div className="bg-white rounded-2xl sm:rounded-3xl p-5 sm:p-10 border border-[#CFE7FA] shadow-card mb-14 grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12">
            {/* Gallery */}
            <div className="lg:col-span-6 flex flex-col items-center">
              <Skeleton className="w-full max-w-xl aspect-[4/3] !rounded-2xl sm:!rounded-3xl" />
              <div className="flex gap-3 mt-3.5">
                {[0, 1, 2, 3].map((i) => (
                  <Skeleton key={i} className="w-16 h-16" />
                ))}
              </div>
            </div>

            {/* Info column */}
            <div className="lg:col-span-6 space-y-4">
              <Skeleton className="h-6 w-28 rounded-md" />
              <Skeleton className="h-10 w-4/5 rounded-md" />
              <div className="pb-6 border-b border-[#E8F4FD]">
                <Skeleton className="h-10 w-32 rounded-md" />
              </div>
              <Skeleton className="h-4 w-full rounded-md" />
              <Skeleton className="h-4 w-11/12 rounded-md" />
              <Skeleton className="h-4 w-3/4 rounded-md" />
              <Skeleton className="h-28 w-full rounded-2xl" />
              <div className="flex gap-3 pt-2">
                <Skeleton className="h-11 w-24" />
                <Skeleton className="h-11 w-24" />
              </div>
              <div className="flex flex-col sm:flex-row gap-3 pt-2">
                <Skeleton className="h-12 w-full sm:w-36 rounded-2xl" />
                <Skeleton className="h-[52px] w-full sm:flex-1 rounded-2xl" />
              </div>
            </div>
          </div>
        </div>
        <span className="sr-only" role="status">
          {t("rt.loadingProduct")}
        </span>
      </main>
    </div>
  );
}
