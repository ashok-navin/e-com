import React from "react";
import { Skeleton } from "@/components/ui/Feedback";

/**
 * Route-level loading state for admin pages (used by each segment's loading.tsx). It draws the dark sidebar
 * and a page outline so nothing jumps when the real page appears. Server-safe: no hooks, no data.
 */
export function AdminPageSkeleton({
  variant = "list",
  label,
}: {
  variant?: "list" | "dashboard";
  label: string;
}) {
  return (
    <div className="h-dvh bg-[#F4FAFF] flex overflow-clip" role="status" aria-busy="true" aria-live="polite">
      <span className="sr-only">{`Loading ${label}`}</span>
      <aside className="hidden lg:block w-60 h-dvh bg-[#0F2942] shrink-0 p-5" aria-hidden="true">
        <div className="h-[18px] w-28 rounded bg-white/10" />
        <div className="mt-8 space-y-3">
          {Array.from({ length: 9 }).map((_, i) => (
            <div key={i} className="h-8 rounded-xl bg-white/5" />
          ))}
        </div>
      </aside>
      <main className="flex-1 min-w-0 overflow-hidden p-4 sm:p-6" aria-hidden="true">
        <Skeleton className="h-7 w-48 mb-2" />
        <Skeleton className="h-4 w-72 max-w-full mb-6" />
        {variant === "dashboard" ? (
          <>
            <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-4 mb-6">
              {Array.from({ length: 6 }).map((_, i) => (
                <div key={i} className="bg-white rounded-2xl p-5 border border-stone-100">
                  <Skeleton className="w-10 h-10 mb-3" />
                  <Skeleton className="h-3 w-24 mb-2" />
                  <Skeleton className="h-7 w-20" />
                </div>
              ))}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 mb-6">
              {Array.from({ length: 4 }).map((_, i) => (
                <Skeleton key={i} className="h-32 w-full" />
              ))}
            </div>
            <Skeleton className="h-56 w-full" />
          </>
        ) : (
          <>
            <div className="flex gap-3 mb-4">
              <Skeleton className="h-10 flex-1 max-w-sm" />
              <Skeleton className="h-10 w-32" />
            </div>
            <div className="bg-white rounded-2xl border border-stone-100 divide-y divide-stone-100">
              {Array.from({ length: 8 }).map((_, i) => (
                <div key={i} className="flex items-center gap-4 p-4">
                  <Skeleton className="h-10 w-10 shrink-0" />
                  <div className="flex-1 space-y-2">
                    <Skeleton className="h-4 w-2/5" />
                    <Skeleton className="h-3 w-1/4" />
                  </div>
                  <Skeleton className="h-6 w-16" />
                </div>
              ))}
            </div>
          </>
        )}
      </main>
    </div>
  );
}
