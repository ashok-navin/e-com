"use client";

import { Printer } from "lucide-react";

/** Opens the browser print dialog. Hidden when printing (see .no-print in the slip's print CSS). */
export function PrintButton() {
  return (
    <button
      type="button"
      onClick={() => window.print()}
      className="no-print inline-flex items-center gap-2 min-h-[44px] px-5 rounded-xl bg-[#0284C7] hover:bg-[#0369A1] text-white text-sm font-bold cursor-pointer"
    >
      <Printer className="w-4 h-4" aria-hidden="true" />
      Print
    </button>
  );
}
