/** Shown while a route's server data loads (all storefront pages are dynamically rendered). */
import { getT } from "@/lib/i18n/server";

export default async function Loading() {
  const t = await getT();
  return (
    <div role="status" aria-live="polite" className="min-h-[60vh] flex flex-col items-center justify-center gap-3 bg-[#faf8f3]">
      <span className="h-9 w-9 rounded-full border-[3px] border-[#CFE7FA] border-t-[#0284C7] animate-spin motion-reduce:animate-none" />
      <span className="text-xs font-medium text-stone-500">{t("rt.loading")}</span>
    </div>
  );
}
