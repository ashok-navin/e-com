"use client";

import React, { useState } from "react";
import Image from "next/image";
import { CheckCircle } from "lucide-react";
import { useT } from "@/lib/i18n/client";

interface CommunityBannerProps {
  bgImage?: string;
}

export const CommunityBanner: React.FC<CommunityBannerProps> = ({ bgImage }) => {
  const t = useT();
  const [email, setEmail] = useState("");
  const [status, setStatus] = useState<"idle" | "loading" | "success">("idle");
  const [feedbackMsg, setFeedbackMsg] = useState<"footer.subAlready" | "home.joinThanks">("home.joinThanks");
  const displayBg = bgImage || "/images/buddy/hero-desktop.png";

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim()) return;

    setStatus("loading");
    try {
      const res = await fetch("/api/subscribers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.trim(), source: "community_banner" }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setStatus("success");
        setFeedbackMsg(data.isDuplicate ? "footer.subAlready" : "home.joinThanks");
        setEmail("");
        setTimeout(() => setStatus("idle"), 5000);
      } else {
        setStatus("idle");
      }
    } catch {
      setStatus("idle");
    }
  };

  return (
    <section className="relative w-full overflow-hidden border-t border-[#CFE7FA] py-8 sm:py-10 bg-[#0F2942]">
      <div className="absolute inset-0 pointer-events-none z-0 opacity-40 overflow-hidden">
        <Image
          data-parallax="0.07"
          src={displayBg}
          alt=""
          fill
          sizes="100vw"
          className="object-cover object-center"
        />
      </div>

      <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col md:flex-row items-center justify-between gap-6">
          <div className="text-center md:text-left">
            <p className="text-xs font-accent uppercase text-[#38BDF8] mb-1">
              {t("home.stay")}
            </p>
            <h2 className="font-serif text-xl sm:text-2xl font-bold text-[#F4FAFF] tracking-tight">
              {t("home.joinTitle")}
            </h2>
            <p className="text-[#CFC6B8] text-sm sm:text-base mt-1">
              {t("home.joinText")}
            </p>
          </div>

          <div className="w-full md:w-auto max-w-sm">
            <form onSubmit={handleSubmit} className="relative">
              <div className="flex items-center bg-[#F4FAFF] rounded-full p-1 shadow-md border border-[#38BDF8]/40">
                <input
                  type="email"
                  required
                  placeholder={t("footer.emailPlaceholder")}
                  aria-label={t("footer.emailLabel")}
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full min-w-0 pl-4 pr-2 py-1.5 text-xs text-[#0F2942] placeholder-[#66584E] bg-transparent focus:outline-none rounded-full"
                />
                <button
                  type="submit"
                  disabled={status === "loading"}
                  className="min-h-[44px] shrink-0 bg-[#0284C7] hover:bg-[#0369A1] text-white px-4 py-2 min-h-[40px] rounded-full text-xs font-semibold transition-colors duration-fast cursor-pointer disabled:opacity-70"
                >
                  {status === "loading" ? t("home.joining") : status === "success" ? t("home.joined") : t("footer.subscribe")}
                </button>
              </div>
              {status === "success" && (
                <div role="status" className="mt-2 text-center md:text-left text-xs font-semibold text-[#E8D399] flex items-center justify-center md:justify-start gap-1">
                  <CheckCircle className="w-3.5 h-3.5" />
                  <span>{t(feedbackMsg)}</span>
                </div>
              )}
            </form>
          </div>
        </div>
      </div>
    </section>
  );
};
