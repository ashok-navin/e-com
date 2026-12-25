"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { ArrowRight, Check, Link2, Search, X } from "lucide-react";
import { ContactIcon, HelpIcon, ParcelIcon } from "@/components/icons/BrandIcons";
import { NoResultsIllustration } from "@/components/illustrations";
import { useT } from "@/lib/i18n/client";
import type { MessageKey } from "@/lib/i18n/core";

type Faq = { question: string; answer: string };

const HELP: { icon: typeof ContactIcon; title: MessageKey; text: MessageKey; href: string; cta: MessageKey }[] = [
  { icon: ContactIcon, title: "faq.talk", text: "faq.talkText", href: "/contact", cta: "nav.contact" },
  { icon: ParcelIcon, title: "nav.shipping", text: "faq.shipText", href: "/shipping", cta: "faq.readPolicy" },
];

/** Case-insensitive match highlighting (plain text only, no HTML injection) */
function Highlight({ text, query }: { text: string; query: string }) {
  const q = query.trim();
  if (!q) return <>{text}</>;
  const lower = text.toLowerCase();
  const needle = q.toLowerCase();
  const parts: React.ReactNode[] = [];
  let i = 0;
  let at = lower.indexOf(needle);
  while (at !== -1) {
    if (at > i) parts.push(text.slice(i, at));
    parts.push(
      <mark key={at} className="bg-[#F6E7B4] text-inherit rounded px-0.5">
        {text.slice(at, at + q.length)}
      </mark>
    );
    i = at + q.length;
    at = lower.indexOf(needle, i);
  }
  parts.push(text.slice(i));
  return <>{parts}</>;
}

export function FaqClient({ title, intro, faqs }: { title: string; intro: string; faqs: Faq[] }) {
  const t = useT();
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState<number | null>(faqs.length ? 0 : null);
  const [copied, setCopied] = useState<number | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  // Deep link: /faq#q-3 opens and scrolls to that question
  useEffect(() => {
    const m = window.location.hash.match(/^#q-(\d+)$/);
    if (m) {
      const idx = Number(m[1]) - 1;
      if (faqs[idx]) {
        setOpen(idx);
        setTimeout(() => document.getElementById(`q-${idx + 1}`)?.scrollIntoView({ behavior: "smooth", block: "center" }), 120);
      }
    }
  }, [faqs]);

  // "/" focuses search, like most help centres
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement;
      if (e.key === "/" && !["INPUT", "TEXTAREA"].includes(el.tagName) && !el.isContentEditable) {
        e.preventDefault();
        inputRef.current?.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    const indexed = faqs.map((f, i) => ({ ...f, i }));
    if (!q) return indexed;
    return indexed.filter((f) => f.question.toLowerCase().includes(q) || f.answer.toLowerCase().includes(q));
  }, [faqs, query]);

  const copyLink = async (i: number) => {
    const url = `${window.location.origin}/faq#q-${i + 1}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopied(i);
      setTimeout(() => setCopied((c) => (c === i ? null : c)), 1800);
    } catch {
      window.location.hash = `q-${i + 1}`;
    }
  };

  return (
    <>
      {/* Hero with search */}
      <section className="relative overflow-hidden border-b border-[#CFE7FA] bg-[radial-gradient(ellipse_at_top,#FBF4E2_0%,#F4FAFF_60%)]">
        <div aria-hidden="true" className="absolute -left-24 top-10 w-72 h-72 rounded-full bg-[#38BDF8]/10 blur-3xl" />
        <div className="relative max-w-3xl mx-auto px-5 sm:px-6 pt-14 pb-12 sm:pt-20 sm:pb-16 text-center">
          <span className="group mx-auto w-16 h-16 rounded-3xl bg-white border border-[#CFE7FA] shadow-[0_14px_30px_-18px_rgba(30,25,22,0.5)] text-[#0284C7] flex items-center justify-center faq-hero-icon">
            <HelpIcon className="w-8 h-8" />
          </span>
          <h1 className="mt-6 font-serif text-3xl sm:text-4xl lg:text-5xl font-bold text-[#0F2942] tracking-tight">{title}</h1>
          {intro && <p className="mt-3 text-base text-[#66584E] max-w-xl mx-auto leading-relaxed">{intro}</p>}

          {faqs.length > 0 && (
            <div className="mt-8 relative max-w-xl mx-auto">
              <Search className="absolute left-5 top-1/2 -translate-y-1/2 w-5 h-5 text-[#6F6256] pointer-events-none" aria-hidden="true" />
              <input
                ref={inputRef}
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={t("faq.searchPh")}
                aria-label={t("faq.searchAria")}
                className="w-full h-14 pr-24 rounded-full bg-white border border-[#CFE7FA] shadow-[0_14px_30px_-20px_rgba(30,25,22,0.45)] text-base text-[#0F2942] placeholder:text-[#A89A8C] focus:outline-none focus:border-[#0284C7] focus:ring-4 focus:ring-[#0284C7]/10 [&::-webkit-search-cancel-button]:hidden"
                style={{ paddingLeft: "3.25rem" }}
              />
              {query ? (
                <button
                  type="button"
                  onClick={() => {
                    setQuery("");
                    inputRef.current?.focus();
                  }}
                  aria-label={t("shop.clearSearch")}
                  className="absolute right-3 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full hover:bg-[#E8F4FD] text-[#66584E] flex items-center justify-center cursor-pointer"
                >
                  <X className="w-4 h-4" aria-hidden="true" />
                </button>
              ) : (
                <kbd className="hidden sm:flex absolute right-4 top-1/2 -translate-y-1/2 h-7 min-w-7 px-2 items-center justify-center rounded-lg border border-[#CFE7FA] bg-[#F4FAFF] text-xs font-semibold text-[#6F6256]">
                  /
                </kbd>
              )}
            </div>
          )}
          {faqs.length > 0 && (
            <p className="mt-4 text-xs text-[#6F6256] tabular-nums" aria-live="polite">
              {query.trim()
                ? t("faq.match", { shown: results.length, total: faqs.length, unit: t(faqs.length === 1 ? "faq.answer" : "faq.answers"), q: query.trim() })
                : `${faqs.length} ${t(faqs.length === 1 ? "faq.answer" : "faq.answers")}`}
            </p>
          )}
        </div>
      </section>

      <div className="max-w-3xl mx-auto px-5 sm:px-6 py-12 sm:py-16">
        {faqs.length === 0 ? (
          <div className="text-center py-10">
            <NoResultsIllustration size="md" className="mx-auto" />
            <h2 className="mt-6 font-serif text-2xl font-bold text-[#0F2942]">{t("faq.emptyTitle")}</h2>
            <p className="mt-2 text-sm text-[#66584E]">{t("faq.emptyText")}</p>
          </div>
        ) : results.length === 0 ? (
          <div className="text-center py-10">
            <NoResultsIllustration size="md" className="mx-auto" />
            <h2 className="mt-6 font-serif text-2xl font-bold text-[#0F2942]">{t("faq.noMatchTitle", { q: query.trim() })}</h2>
            <p className="mt-2 text-sm text-[#66584E]">{t("faq.noMatchText")}</p>
            <div className="mt-6 flex justify-center gap-3 flex-wrap">
              <button type="button" onClick={() => setQuery("")} className="min-h-[46px] px-5 rounded-full border border-[#CFE7FA] text-sm font-semibold text-[#0F2942] cursor-pointer">
                {t("faq.showAll")}
              </button>
              <Link href="/contact" className="inline-flex items-center gap-2 min-h-[46px] px-5 rounded-full bg-[#0284C7] text-white text-sm font-semibold">
                {t("faq.askTeam")} <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </Link>
            </div>
          </div>
        ) : (
          <ul className="space-y-3">
            {results.map((f) => {
              const isOpen = open === f.i || Boolean(query.trim() && results.length <= 3);
              return (
                <li
                  key={f.i}
                  id={`q-${f.i + 1}`}
                  className={`scroll-mt-32 rounded-3xl border bg-white transition-[border-color,box-shadow] duration-300 ${
                    isOpen ? "border-[#38BDF8]/50 shadow-[0_18px_40px_-28px_rgba(30,25,22,0.45)]" : "border-[#CFE7FA] hover:border-[#D9CDB6]"
                  }`}
                >
                  <h2>
                    <button
                      type="button"
                      onClick={() => setOpen(isOpen ? null : f.i)}
                      aria-expanded={isOpen}
                      aria-controls={`a-${f.i + 1}`}
                      className="w-full flex items-center gap-4 text-left px-5 sm:px-6 py-5 cursor-pointer"
                    >
                      <span className="w-8 h-8 shrink-0 rounded-full bg-[#F0F9FF] text-[#7A5F14] text-xs font-bold flex items-center justify-center tabular-nums">
                        {String(f.i + 1).padStart(2, "0")}
                      </span>
                      <span className="flex-1 font-serif text-[17px] sm:text-lg font-bold text-[#0F2942] leading-snug">
                        <Highlight text={f.question} query={query} />
                      </span>
                      <span
                        aria-hidden="true"
                        className={`relative w-8 h-8 shrink-0 rounded-full flex items-center justify-center transition-colors duration-300 ${isOpen ? "bg-[#0284C7]" : "bg-[#E8F4FD]"}`}
                      >
                        <span className={`absolute w-3 h-[2px] rounded-full ${isOpen ? "bg-white" : "bg-[#0F2942]"}`} />
                        <span className={`absolute w-3 h-[2px] rounded-full transition-transform duration-300 ${isOpen ? "bg-white rotate-0" : "bg-[#0F2942] rotate-90"}`} />
                      </span>
                    </button>
                  </h2>
                  {/* Height animates with grid rows (no measuring); hidden answers stay out of the tab order */}
                  <div id={`a-${f.i + 1}`} role="region" className={`grid transition-[grid-template-rows] duration-300 ease-out ${isOpen ? "grid-rows-[1fr]" : "grid-rows-[0fr]"}`}>
                    <div className="overflow-hidden" inert={!isOpen}>
                      <div className="px-5 sm:px-6 pb-5 pl-[4.25rem] sm:pl-[4.5rem]">
                        <p className="text-base text-[#4A3F37] leading-relaxed whitespace-pre-line">
                          <Highlight text={f.answer} query={query} />
                        </p>
                        <button
                          type="button"
                          onClick={() => copyLink(f.i)}
                          className="mt-4 inline-flex items-center gap-1.5 text-xs font-semibold text-[#6F6256] hover:text-[#0284C7] cursor-pointer"
                        >
                          {copied === f.i ? (
                            <>
                              <Check className="w-3.5 h-3.5 text-[#2F6B3A]" aria-hidden="true" /> <span className="text-[#2F6B3A]">{t("faq.copied")}</span>
                            </>
                          ) : (
                            <>
                              <Link2 className="w-3.5 h-3.5" aria-hidden="true" /> {t("faq.copyLink")}
                            </>
                          )}
                        </button>
                      </div>
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        )}

        {/* Still need help */}
        <section className="mt-14" aria-labelledby="help-title">
          <h2 id="help-title" className="font-serif text-2xl font-bold text-[#0F2942] text-center">
            {t("faq.stillHelp")}
          </h2>
          <div className="mt-6 grid sm:grid-cols-3 gap-3">
            {HELP.map((h) => {
              const Icon = h.icon;
              return (
                <Link
                  key={h.href}
                  href={h.href}
                  className="group flex flex-col gap-3 p-5 rounded-3xl bg-white border border-[#CFE7FA] hover:border-[#38BDF8] hover:-translate-y-0.5 hover:shadow-[0_18px_36px_-24px_rgba(30,25,22,0.5)] transition-all duration-300"
                >
                  <span className="w-11 h-11 rounded-2xl bg-[#E0F2FE] text-[#0284C7] flex items-center justify-center transition-colors group-hover:bg-[#0284C7] group-hover:text-white">
                    <Icon className="w-6 h-6" />
                  </span>
                  <span>
                    <span className="block font-semibold text-[#0F2942]">{t(h.title)}</span>
                    <span className="block text-xs text-[#66584E] mt-0.5">{t(h.text)}</span>
                  </span>
                  <span className="mt-auto inline-flex items-center gap-1.5 text-xs font-semibold text-[#0284C7]">
                    {t(h.cta)} <ArrowRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-1" aria-hidden="true" />
                  </span>
                </Link>
              );
            })}
          </div>
        </section>
      </div>
    </>
  );
}
