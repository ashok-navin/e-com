"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import { AnimatePresence, m, useReducedMotion } from "motion/react";
import { ArrowUp, Check, RotateCcw, Square, X } from "lucide-react";
import { useCart } from "@/context/CartContext";
import type { Product } from "@/types";
import type { AssistantProduct } from "@/lib/assistant/service";
import { stripProductTags } from "@/lib/assistant/prompt";

/**
 * "Buddy Craftwork Care Guide": a consultative shopping assistant that answers in English, Tamil or
 * Tanglish (whichever the shopper uses) and recommends real catalogue products as cards with
 * Add to cart. The conversation lives only in this browser tab (sessionStorage).
 */

type Msg = { id: string; role: "user" | "assistant"; content: string; products?: AssistantProduct[]; error?: boolean };

const STORAGE_KEY = "drbeepys_assistant_v1";
const TEASER_KEY = "drbeepys_assistant_teaser";
const MAX_CHARS = 800;

const STARTERS = [
  "Daily use ku best comb edhu?",
  "Which bouquet or magic box is best for a birthday?",
  "எனக்கு ஒரு பரிசுப் பொருள் வேண்டும்",
  "What's on offer right now?",
];

const uid = () => Math.random().toString(36).slice(2, 10);

/* ───────────── tiny safe formatter: paragraphs, "- " lists, **bold** (no HTML) ───────────── */

function inline(text: string, key: string) {
  return text.split(/(\*\*[^*]+\*\*)/g).map((part, i) =>
    part.startsWith("**") && part.endsWith("**") ? (
      <strong key={`${key}-${i}`} className="font-semibold text-[#0F2942]">
        {part.slice(2, -2)}
      </strong>
    ) : (
      <React.Fragment key={`${key}-${i}`}>{part}</React.Fragment>
    )
  );
}

function RichText({ text }: { text: string }) {
  const blocks = text.split(/\n{2,}/);
  return (
    <>
      {blocks.map((block, bi) => {
        const lines = block.split("\n").filter((l) => l.trim());
        const isList = lines.length > 0 && lines.every((l) => /^\s*([-•*]|\d+[.)])\s+/.test(l));
        if (isList) {
          return (
            <ul key={bi} className="space-y-1 my-1">
              {lines.map((l, li) => (
                <li key={li} className="flex gap-2">
                  <span aria-hidden="true" className="mt-[0.55em] w-1 h-1 rounded-full bg-[#38BDF8] shrink-0" />
                  <span>{inline(l.replace(/^\s*([-•*]|\d+[.)])\s+/, ""), `${bi}-${li}`)}</span>
                </li>
              ))}
            </ul>
          );
        }
        return (
          <p key={bi} className="whitespace-pre-line">
            {inline(block.trim(), String(bi))}
          </p>
        );
      })}
    </>
  );
}

/* ───────────── pieces ───────────── */

function GuideMark({ size = 20 }: { size?: number }) {
  // Neem leaf with a small spark: the assistant's mark
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true" fill="none">
      <path d="M12 3C17 7 17.5 14 12 21C6.5 14 7 7 12 3Z" fill="#38BDF8" opacity="0.95" />
      <path d="M12 6.5V18" stroke="#0F2942" strokeWidth="1.2" strokeLinecap="round" opacity="0.55" />
      <path d="M19 2.5l.6 1.6 1.6.6-1.6.6-.6 1.6-.6-1.6-1.6-.6 1.6-.6z" fill="#F3E2B0" />
    </svg>
  );
}

function Typing() {
  return (
    <span className="inline-flex items-center gap-1 py-1" aria-label="Typing">
      {[0, 1, 2].map((i) => (
        <span key={i} className="assistant-dot w-1.5 h-1.5 rounded-full bg-[#38BDF8]" style={{ animationDelay: `${i * 0.16}s` }} />
      ))}
    </span>
  );
}

function ProductCard({ p }: { p: AssistantProduct }) {
  const { addToCart } = useCart();
  const [added, setAdded] = useState(false);
  const name = p.displayName || p.name;
  const href = `/product/${p.slug}`;

  const add = (e: React.MouseEvent<HTMLButtonElement>) => {
    const product = { ...p, description: "", rating: 0, reviewCount: 0 } as unknown as Product;
    addToCart(product, 1, undefined, e);
    setAdded(true);
    window.setTimeout(() => setAdded(false), 2200);
  };

  return (
    <div className="assistant-card flex gap-3 p-2.5 rounded-2xl bg-white border border-[#EDE5D6] shadow-[0_6px_20px_-12px_rgba(30,25,22,0.35)]">
      <Link href={href} className="relative w-16 h-16 shrink-0 overflow-hidden rounded-xl bg-[#F4EFE6]">
        <Image src={p.image} alt={name} fill sizes="64px" className="object-cover" />
      </Link>
      <div className="min-w-0 flex-1 flex flex-col">
        <Link href={href} className="text-sm font-semibold leading-snug text-[#0F2942] line-clamp-2 hover:text-[#0284C7]">
          {name}
        </Link>
        <div className="mt-0.5 flex items-baseline gap-1.5 tabular-nums">
          <span className="text-sm font-bold text-[#0284C7]">₹{p.price.toLocaleString("en-IN")}</span>
          {p.mrp && <span className="text-xs text-[#736C66] line-through">₹{p.mrp.toLocaleString("en-IN")}</span>}
        </div>
        {p.offerBadge && <span className="mt-0.5 text-xs leading-tight font-accent uppercase text-[#2F6B3A]">{p.offerBadge}</span>}
        <div className="mt-auto pt-1.5 flex items-center gap-2">
          {!p.inStock ? (
            <span className="text-xs font-semibold text-stone-500">Out of stock</span>
          ) : p.hasVariants ? (
            <Link href={href} className="text-xs font-semibold px-3 py-1.5 rounded-full bg-[#0F2942] text-white hover:bg-[#0284C7] transition-colors">
              Choose size
            </Link>
          ) : (
            <button
              type="button"
              onClick={add}
              className={`inline-flex items-center gap-1 text-xs font-semibold px-3 py-1.5 rounded-full transition-colors ${
                added ? "bg-[#2F6B3A] text-white" : "bg-[#0284C7] text-white hover:bg-[#9E1820]"
              }`}
            >
              {added ? (
                <>
                  <Check className="w-3 h-3" aria-hidden="true" /> Added
                </>
              ) : (
                "Add to cart"
              )}
            </button>
          )}
          <Link href={href} className="text-xs font-semibold text-[#6B5E54] hover:text-[#0284C7] underline-offset-2 hover:underline">
            View
          </Link>
        </div>
      </div>
    </div>
  );
}

/* ───────────── main widget ───────────── */

export function ShopAssistant() {
  const pathname = usePathname() || "/";
  const { cart } = useCart();
  const reduce = useReducedMotion();
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<Msg[]>([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [teaser, setTeaser] = useState(false);
  const [announce, setAnnounce] = useState("");
  const abortRef = useRef<AbortController | null>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const launcherRef = useRef<HTMLButtonElement>(null);
  const hidden = pathname.startsWith("/admin") || pathname.startsWith("/checkout");

  // Restore this tab's conversation
  useEffect(() => {
    try {
      const saved = sessionStorage.getItem(STORAGE_KEY);
      if (saved) setMessages((JSON.parse(saved) as Msg[]).filter((m) => m && m.content && !m.error).slice(-24));
    } catch {
      /* ignore */
    }
  }, []);
  useEffect(() => {
    if (busy) return;
    try {
      sessionStorage.setItem(STORAGE_KEY, JSON.stringify(messages.slice(-24)));
    } catch {
      /* storage full or blocked */
    }
  }, [messages, busy]);

  // A gentle one-time hello bubble per visit
  useEffect(() => {
    if (hidden || open) return;
    let shown = false;
    try {
      shown = sessionStorage.getItem(TEASER_KEY) === "1";
    } catch {
      /* ignore */
    }
    if (shown) return;
    const t1 = window.setTimeout(() => {
      setTeaser(true);
      try {
        sessionStorage.setItem(TEASER_KEY, "1");
      } catch {
        /* ignore */
      }
    }, 7000);
    const t2 = window.setTimeout(() => setTeaser(false), 17000);
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
    };
  }, [hidden, open]);

  // Keep the newest message in view
  useEffect(() => {
    const el = listRef.current;
    if (el) el.scrollTo({ top: el.scrollHeight, behavior: reduce ? "auto" : "smooth" });
  }, [messages, busy, open, reduce]);

  // Focus the input on open, Escape closes, focus returns to the launcher
  useEffect(() => {
    if (!open) return;
    const t = window.setTimeout(() => inputRef.current?.focus(), 120);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        launcherRef.current?.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.clearTimeout(t);
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);

  // Phones: the chat covers the screen, so stop the page behind it from scrolling
  useEffect(() => {
    if (!open || window.matchMedia("(min-width: 1024px)").matches) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, [open]);

  const send = useCallback(
    async (textRaw: string) => {
      const text = textRaw.trim().slice(0, MAX_CHARS);
      if (!text || busy) return;
      const userMsg: Msg = { id: uid(), role: "user", content: text };
      const replyId = uid();
      const history = [...messages.filter((m) => !m.error), userMsg];
      setMessages([...history, { id: replyId, role: "assistant", content: "" }]);
      setInput("");
      setBusy(true);
      setAnnounce("");

      const controller = new AbortController();
      abortRef.current = controller;
      const patch = (fn: (m: Msg) => Msg) => setMessages((all) => all.map((m) => (m.id === replyId ? fn(m) : m)));
      const viewing = pathname.startsWith("/product/") ? decodeURIComponent(pathname.split("/")[2] || "") : undefined;

      let full = "";
      try {
        const res = await fetch("/api/assistant/chat", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            messages: history.map(({ role, content }) => ({ role, content })),
            viewing,
            cart: cart.map((c) => c.product.slug),
          }),
          signal: controller.signal,
        });
        if (!res.ok || !res.body) {
          const data = await res.json().catch(() => ({}));
          throw new Error(data?.error || "Something went wrong. Please try again.");
        }
        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buffer = "";
        for (;;) {
          const { value, done } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const lines = buffer.split("\n");
          buffer = lines.pop() || "";
          for (const l of lines) {
            if (!l.trim()) continue;
            const evt = JSON.parse(l) as { type: string; text?: string; products?: AssistantProduct[]; message?: string };
            if (evt.type === "delta" && evt.text) {
              full += evt.text;
              patch((m) => ({ ...m, content: full }));
            } else if (evt.type === "done") {
              patch((m) => ({ ...m, content: full, products: evt.products || [] }));
            } else if (evt.type === "error") {
              throw new Error(evt.message || "Something went wrong.");
            }
          }
        }
        setAnnounce(stripProductTags(full));
      } catch (err) {
        if (controller.signal.aborted) {
          patch((m) => ({ ...m, content: full || "(stopped)" }));
        } else {
          patch((m) => ({ ...m, content: (err as Error).message || "Something went wrong.", error: true }));
        }
      } finally {
        setBusy(false);
        abortRef.current = null;
      }
    },
    [busy, messages, pathname, cart]
  );

  const retry = () => {
    const lastUser = [...messages].reverse().find((m) => m.role === "user");
    if (!lastUser) return;
    setMessages((all) => {
      const i = all.findIndex((m) => m.id === lastUser.id);
      return all.slice(0, i);
    });
    window.setTimeout(() => send(lastUser.content), 0);
  };

  const reset = () => {
    abortRef.current?.abort();
    setMessages([]);
    inputRef.current?.focus();
  };

  if (hidden) return null;

  const last = messages[messages.length - 1];

  return (
    <>
      {/* Launcher */}
      <div className="fixed z-40 right-4 bottom-[calc(var(--mobile-nav-h)+0.9rem)] lg:right-6 lg:bottom-6 flex items-end gap-3 pointer-events-none">
        <AnimatePresence>
          {teaser && !open && (
            <m.button
              type="button"
              onClick={() => {
                setTeaser(false);
                setOpen(true);
              }}
              initial={reduce ? false : { opacity: 0, y: 8, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 6, scale: 0.97 }}
              transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
              className="pointer-events-auto mb-2 max-w-[220px] text-left text-sm leading-snug rounded-2xl rounded-br-md bg-white text-[#0F2942] border border-[#EDE5D6] shadow-[0_14px_40px_-14px_rgba(30,25,22,0.45)] px-4 py-3"
            >
              <span className="font-semibold">Vanakkam!</span> Need help choosing the right comb or oil? Ask me in English, தமிழ் or Tanglish.
            </m.button>
          )}
        </AnimatePresence>
        <button
          ref={launcherRef}
          type="button"
          onClick={() => {
            setTeaser(false);
            setOpen((o) => !o);
          }}
          aria-expanded={open}
          aria-controls="shop-assistant"
          aria-label={open ? "Close the shopping assistant" : "Open the shopping assistant"}
          className="assistant-launcher pointer-events-auto relative grid place-items-center w-14 h-14 rounded-full bg-[radial-gradient(circle_at_30%_25%,#3A2A22,#0F2942_70%)] text-[#F3E2B0] shadow-[0_14px_34px_-10px_rgba(30,25,22,0.65)] ring-1 ring-[#38BDF8]/60 hover:scale-105 active:scale-95 transition-transform"
        >
          {!open && <span aria-hidden="true" className="assistant-halo absolute inset-0 rounded-full" />}
          {open ? <X className="w-5 h-5" aria-hidden="true" /> : <GuideMark size={26} />}
        </button>
      </div>

      {/* Panel */}
      <AnimatePresence>
        {open && (
          <m.section
            id="shop-assistant"
            role="dialog"
            aria-label="Buddy Craftwork shopping assistant"
            initial={reduce ? { opacity: 0 } : { opacity: 0, y: 24, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={reduce ? { opacity: 0 } : { opacity: 0, y: 16, scale: 0.98 }}
            transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
            className="fixed z-[60] inset-0 lg:inset-auto lg:right-6 lg:bottom-24 lg:w-[400px] lg:h-[min(660px,calc(100vh-8rem))] flex flex-col overflow-hidden bg-[#F4FAFF] lg:rounded-[28px] lg:border lg:border-[#E8DFCF] shadow-[0_30px_80px_-24px_rgba(30,25,22,0.55)] origin-bottom-right"
          >
            {/* Header */}
            <header className="relative shrink-0 px-5 pt-[calc(env(safe-area-inset-top)+1rem)] lg:pt-4 pb-4 text-[#F4FAFF] bg-[linear-gradient(135deg,#0F2942_0%,#2B1D17_55%,#5A1418_100%)] overflow-hidden">
              <span aria-hidden="true" className="absolute -right-10 -top-12 w-40 h-40 rounded-full bg-[#38BDF8]/15 blur-2xl" />
              <div className="relative flex items-center gap-3">
                <span className="grid place-items-center w-11 h-11 rounded-full bg-[#F4FAFF]/10 ring-1 ring-[#38BDF8]/50">
                  <GuideMark size={24} />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="font-serif text-[17px] font-bold leading-tight">Buddy Craftwork Gift Guide</p>
                  <p className="mt-0.5 flex items-center gap-1.5 whitespace-nowrap text-xs text-[#E6DDCF]/85">
                    <span aria-hidden="true" className="w-1.5 h-1.5 shrink-0 rounded-full bg-[#7BD389]" />
                    AI guide · English · தமிழ் · Tanglish
                  </p>
                </div>
                {messages.length > 0 && (
                  <button
                    type="button"
                    onClick={reset}
                    title="Start a new chat"
                    aria-label="Start a new chat"
                    className="grid place-items-center w-9 h-9 rounded-full hover:bg-white/10 transition-colors"
                  >
                    <RotateCcw className="w-4 h-4" aria-hidden="true" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setOpen(false);
                    launcherRef.current?.focus();
                  }}
                  aria-label="Close the shopping assistant"
                  className="grid place-items-center w-9 h-9 rounded-full hover:bg-white/10 transition-colors"
                >
                  <X className="w-5 h-5" aria-hidden="true" />
                </button>
              </div>
            </header>

            {/* Conversation */}
            <div ref={listRef} className="flex-1 overflow-y-auto overscroll-contain px-4 py-5 space-y-4 text-[14px] leading-relaxed text-[#3B312B]">
              <div className="assistant-in flex gap-2.5">
                <span className="mt-0.5 grid place-items-center w-7 h-7 shrink-0 rounded-full bg-[#0F2942]">
                  <GuideMark size={15} />
                </span>
                <div className="rounded-2xl rounded-tl-md bg-white border border-[#EDE5D6] px-4 py-3 shadow-[0_4px_18px_-12px_rgba(30,25,22,0.3)]">
                  <p>
                    <span className="font-semibold text-[#0F2942]">Vanakkam! 🙏</span> I&apos;m your care guide. Tell me what you&apos;re
                    looking for and I&apos;ll help you pick the right product. English, தமிழ் or Tanglish, any is fine.
                  </p>
                </div>
              </div>

              {messages.length === 0 && (
                <div className="flex flex-wrap gap-2 pl-9">
                  {STARTERS.map((s, i) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => send(s)}
                      className="assistant-chip text-left text-[12.5px] px-3.5 py-2 rounded-full bg-white border border-[#E3D7C2] text-[#3B312B] hover:border-[#0284C7] hover:text-[#0284C7] transition-colors"
                      style={{ animationDelay: `${0.12 + i * 0.06}s` }}
                    >
                      {s}
                    </button>
                  ))}
                </div>
              )}

              {messages.map((msg) =>
                msg.role === "user" ? (
                  <div key={msg.id} className="assistant-in flex justify-end">
                    <p className="max-w-[82%] whitespace-pre-line rounded-2xl rounded-tr-md bg-[#0284C7] text-white px-4 py-2.5 shadow-[0_8px_20px_-12px_rgba(184,29,36,0.7)]">
                      {msg.content}
                    </p>
                  </div>
                ) : (
                  <div key={msg.id} className="assistant-in flex gap-2.5">
                    <span className="mt-0.5 grid place-items-center w-7 h-7 shrink-0 rounded-full bg-[#0F2942]">
                      <GuideMark size={15} />
                    </span>
                    <div className="min-w-0 flex-1 space-y-2.5">
                      <div
                        className={`inline-block max-w-full rounded-2xl rounded-tl-md px-4 py-3 border ${
                          msg.error ? "bg-[#FFF4F2] border-[#F2C9C4] text-[#8A1C1C]" : "bg-white border-[#EDE5D6] shadow-[0_4px_18px_-12px_rgba(30,25,22,0.3)]"
                        }`}
                      >
                        {msg.content ? (
                          <div className="space-y-2">
                            <RichText text={stripProductTags(msg.content, busy && msg === last)} />
                            {busy && msg === last && <span aria-hidden="true" className="assistant-caret" />}
                          </div>
                        ) : (
                          <Typing />
                        )}
                        {msg.error && (
                          <button type="button" onClick={retry} className="mt-2 text-xs font-semibold underline underline-offset-2">
                            Try again
                          </button>
                        )}
                      </div>
                      {msg.products && msg.products.length > 0 && (
                        <div className="space-y-2">
                          {msg.products.map((p, i) => (
                            <div key={p.slug} className="assistant-in" style={{ animationDelay: `${i * 0.08}s` }}>
                              <ProductCard p={p} />
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                )
              )}
            </div>
            <p className="sr-only" aria-live="polite">
              {announce}
            </p>

            {/* Composer */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                send(input);
              }}
              className="shrink-0 px-4 pt-3 pb-[calc(env(safe-area-inset-bottom)+0.75rem)] lg:pb-3 border-t border-[#EDE5D6] bg-white/80 backdrop-blur"
            >
              <div className="flex items-end gap-2 rounded-2xl bg-white border border-[#E3D7C2] focus-within:border-[#0284C7] focus-within:ring-2 focus-within:ring-[#0284C7]/15 transition-shadow px-3 py-2">
                <label htmlFor="assistant-input" className="sr-only">
                  Your message
                </label>
                <textarea
                  id="assistant-input"
                  ref={inputRef}
                  rows={1}
                  value={input}
                  maxLength={MAX_CHARS}
                  onChange={(e) => {
                    setInput(e.target.value);
                    e.target.style.height = "auto";
                    e.target.style.height = `${Math.min(e.target.scrollHeight, 120)}px`;
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                      e.preventDefault();
                      send(input);
                    }
                  }}
                  placeholder="Ask about combs, oils, gifts…"
                  className="flex-1 resize-none bg-transparent outline-none focus:outline-none focus-visible:outline-none focus-visible:shadow-none text-[14px] leading-6 max-h-[120px] py-1 placeholder:text-stone-400"
                />
                {busy ? (
                  <button
                    type="button"
                    onClick={() => abortRef.current?.abort()}
                    aria-label="Stop the reply"
                    className="grid place-items-center w-9 h-9 shrink-0 rounded-full bg-[#0F2942] text-white"
                  >
                    <Square className="w-3.5 h-3.5 fill-current" aria-hidden="true" />
                  </button>
                ) : (
                  <button
                    type="submit"
                    disabled={!input.trim()}
                    aria-label="Send"
                    className="grid place-items-center w-9 h-9 shrink-0 rounded-full bg-[#0284C7] text-white disabled:bg-stone-200 disabled:text-stone-400 hover:bg-[#9E1820] transition-colors"
                  >
                    <ArrowUp className="w-4 h-4" aria-hidden="true" />
                  </button>
                )}
              </div>
              <p className="mt-2 text-center text-[10.5px] text-stone-400">
                AI guide, can make mistakes. Never share payment details or OTPs here.
              </p>
            </form>
          </m.section>
        )}
      </AnimatePresence>
    </>
  );
}
