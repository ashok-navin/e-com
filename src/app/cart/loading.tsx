import React from "react";
import { Skeleton } from "@/components/ui/Feedback";
import { getT } from "@/lib/i18n/server";

/** Cart skeleton: same grid as CartClient so nothing jumps when the cart renders. */
export default async function CartLoading() {
  const t = await getT();
  return (
    <div className="min-h-screen bg-[#faf8f3]" aria-busy="true">
      <span className="sr-only" role="status">
        {t("rt.loadingCart")}
      </span>
      <div className="h-16 sm:h-20 bg-white border-b border-stone-100" />
      <section className="py-8 sm:py-12">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <Skeleton className="h-3 w-32 mb-6" />
          <div className="flex justify-center gap-6 mb-8">
            {[0, 1, 2].map((i) => (
              <Skeleton key={i} className="w-10 h-10 !rounded-full" />
            ))}
          </div>
          <Skeleton className="h-9 w-56 mb-2" />
          <Skeleton className="h-4 w-64 mb-10" />
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
            <div className="lg:col-span-7 space-y-5">
              <div className="bg-white rounded-2xl border border-stone-100 shadow-card divide-y divide-stone-100">
                {[0, 1, 2].map((i) => (
                  <div key={i} className="flex gap-4 p-4 md:px-6 md:py-5">
                    <Skeleton className="w-20 h-20 shrink-0" />
                    <div className="flex-1 space-y-2 pt-1">
                      <Skeleton className="h-4 w-3/5" />
                      <Skeleton className="h-3 w-1/4" />
                      <div className="flex justify-between items-end pt-2">
                        <Skeleton className="h-5 w-16" />
                        <Skeleton className="h-11 w-32" />
                      </div>
                    </div>
                  </div>
                ))}
              </div>
              <Skeleton className="h-36 w-full !rounded-2xl" />
            </div>
            <div className="lg:col-span-5">
              <div className="bg-white rounded-2xl border border-stone-100 shadow-card p-6 sm:p-8 space-y-4">
                <Skeleton className="h-6 w-40" />
                <Skeleton className="h-4 w-full" />
                <Skeleton className="h-4 w-full" />
                <Skeleton className="h-8 w-full" />
                <Skeleton className="h-[52px] w-full !rounded-full" />
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
