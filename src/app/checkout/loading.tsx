import React from "react";
import { Skeleton } from "@/components/ui/Feedback";
import { getT } from "@/lib/i18n/server";

/** Checkout skeleton: payment + billing cards on the left, order summary on the right. */
export default async function CheckoutLoading() {
  const t = await getT();
  return (
    <div className="min-h-screen bg-[#faf8f3]" aria-busy="true">
      <span className="sr-only" role="status">
        {t("rt.loadingCheckout")}
      </span>
      <div className="h-16 sm:h-20 bg-white border-b border-stone-100" />
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-10">
        <Skeleton className="h-10 w-36 !rounded-full mb-6" />
        <div className="flex justify-center gap-6 mb-8">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="w-10 h-10 !rounded-full" />
          ))}
        </div>
        <div className="flex flex-col items-center mb-10 gap-2">
          <Skeleton className="h-10 w-64" />
          <Skeleton className="h-4 w-72 max-w-full" />
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          <div className="lg:col-span-7 space-y-6">
            <div className="bg-white rounded-2xl border border-stone-100 shadow-card p-6 sm:p-8 space-y-3">
              <Skeleton className="h-6 w-44 mb-2" />
              {[0, 1, 2, 3].map((i) => (
                <Skeleton key={i} className="h-[72px] w-full" />
              ))}
            </div>
            <div className="bg-white rounded-2xl border border-stone-100 shadow-card p-6 sm:p-8 space-y-4">
              <Skeleton className="h-6 w-40 mb-2" />
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <Skeleton className="h-12 w-full" />
                <Skeleton className="h-12 w-full" />
              </div>
              <Skeleton className="h-12 w-full" />
              <Skeleton className="h-24 w-full" />
            </div>
          </div>
          <div className="lg:col-span-5">
            <div className="bg-white rounded-2xl border border-stone-100 shadow-card p-6 sm:p-8 space-y-4">
              <Skeleton className="h-6 w-40" />
              {[0, 1].map((i) => (
                <div key={i} className="flex gap-3 items-center">
                  <Skeleton className="w-16 h-16 shrink-0" />
                  <div className="flex-1 space-y-2">
                    <Skeleton className="h-4 w-3/4" />
                    <Skeleton className="h-3 w-1/3" />
                  </div>
                  <Skeleton className="h-11 w-28" />
                </div>
              ))}
              <Skeleton className="h-11 w-full" />
              <Skeleton className="h-8 w-full" />
              <Skeleton className="h-[52px] w-full !rounded-full" />
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
