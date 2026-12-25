"use client";

import React, { useState } from "react";
import Link from "next/link";
import { Leaf } from "lucide-react";
import { BRAND } from "@/lib/brand-tokens";

interface LogoProps {
  variant?: "dark" | "light";
  className?: string;
  size?: "sm" | "md" | "lg";
  logoUrl?: string;
  brandName?: string;
}

export const Logo: React.FC<LogoProps> = ({
  variant = "dark",
  className = "",
  size = "md",
  logoUrl,
  brandName,
}) => {
  const isLight = variant === "light";
  const [imgError, setImgError] = useState(false);

  const displayBrand = brandName || BRAND.name;
  const src = logoUrl || BRAND.logoPath;
  const heightClass = size === "sm" ? "h-9 sm:h-10" : size === "lg" ? "h-14 sm:h-16" : "h-11 sm:h-14";

  return (
    <Link
      href="/"
      className={`inline-flex items-center group transition-transform duration-300 hover:scale-[1.02] ${className}`}
      aria-label={`${displayBrand} Home`}
    >
      <div className={`relative ${heightClass} w-auto flex items-center gap-2.5`}>
        {!imgError && src ? (
          <div
            className={`relative ${heightClass} flex items-center ${
              isLight ? "bg-white/95 px-2.5 py-1 rounded-xl shadow-sm" : ""
            }`}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={src}
              alt={`${displayBrand} Logo`}
              width={350}
              height={236}
              onError={() => setImgError(true)}
              className="h-full w-auto object-contain transition-opacity duration-300"
              loading="eager"
            />
          </div>
        ) : (
          <div className="flex items-center gap-2 select-none">
            <div
              className={`w-8 h-8 rounded-full flex items-center justify-center border ${
                isLight
                  ? "bg-white/10 border-[#38BDF8]/60 text-[#38BDF8]"
                  : "bg-[#E0F2FE] border-[#38BDF8]/50 text-[#0284C7]"
              }`}
            >
              <Leaf className="w-4 h-4" />
            </div>
            <span
              className={`font-serif text-lg sm:text-2xl font-bold tracking-tight ${
                isLight ? "text-white" : "text-[#0F2942]"
              }`}
            >
              {displayBrand}
            </span>
          </div>
        )}
      </div>
    </Link>
  );
};
