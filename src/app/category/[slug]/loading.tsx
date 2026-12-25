import React from "react";
import { AnnouncementBar } from "@/components/home/AnnouncementBar";
import { Header } from "@/components/home/Header";
import { Skeleton } from "@/components/ui/Feedback";
import { getT } from "@/lib/i18n/server";

/** Category route skeleton: breadcrumb, intro card and the same ProductCard grid as the real page. */
export default async function CategoryLoading() {
  const t = await getT();
  return (
    <div className="min-h-screen flex flex-col bg-[#F4FAFF]">
      <AnnouncementBar />
      <Header />
      <main className="flex-1 py-10 sm:py-14" aria-busy="true" aria-label={t("rt.loadingCategory")}>
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <Skeleton className="h-4 w-48 mb-6 rounded-md" />

          <div className="bg-white rounded-3xl p-6 sm:p-10 border border-[#CFE7FA] shadow-card mb-10 flex flex-col md:flex-row items-center gap-8 justify-between">
            <div className="max-w-xl w-full space-y-3">
              <Skeleton className="h-6 w-28 rounded-full" />
              <Skeleton className="h-9 w-3/4 rounded-md" />
              <Skeleton className="h-4 w-full rounded-md" />
              <Skeleton className="h-4 w-2/3 rounded-md" />
            </div>
            <Skeleton className="w-44 sm:w-52 aspect-[4/3] rounded-2xl shrink-0" />
          </div>

          <Skeleton className="h-7 w-40 mb-6 rounded-md" />
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-6" aria-hidden="true">
            {Array.from({ length: 8 }).map((_, i) => (
              <div key={i} className="bg-white rounded-2xl border border-[#CFE7FA] overflow-hidden flex flex-col">
                <Skeleton className="aspect-[4/3] w-full !rounded-none" />
                <div className="p-4 space-y-2">
                  <Skeleton className="h-2.5 w-16 rounded" />
                  <Skeleton className="h-4 w-4/5 rounded-md" />
                  <Skeleton className="h-6 w-16 rounded-md !mt-4" />
                  <Skeleton className="h-11 w-full !mt-3 rounded-xl" />
                </div>
              </div>
            ))}
          </div>
        </div>
        <span className="sr-only" role="status">
          {t("rt.loadingProducts")}
        </span>
      </main>
    </div>
  );
}
