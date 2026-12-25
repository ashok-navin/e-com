"use client";

import React, { useEffect, useRef, useState } from "react";
import { Bike, Package, Send, Ticket } from "lucide-react";

/**
 * Small "you did it" moments for the shopping journey. Each one only decorates a real state change
 * that already happened (never a fake success), is aria-hidden where purely visual, and is static
 * under reduced motion (all keyframes live in globals.css inside prefers-reduced-motion: no-preference).
 */

/* ───────────── Leaf burst (wishlist, free delivery unlocked) ───────────── */

export function LeafBurst({ count = 8, className = "" }: { count?: number; className?: string }) {
  return (
    <span aria-hidden="true" className={`leaf-burst pointer-events-none absolute inset-0 ${className}`}>
      {Array.from({ length: count }, (_, i) => (
        <span key={i} className="leaf-burst-leaf" style={{ ["--a" as string]: `${(360 / count) * i}deg`, ["--d" as string]: `${i % 2 ? 26 : 34}px` }}>
          <svg viewBox="0 0 10 16" width="8" height="12">
            <path d="M5 0C9 4 9 11 5 16C1 11 1 4 5 0Z" fill={i % 3 === 0 ? "#38BDF8" : "#2F6B3A"} />
          </svg>
        </span>
      ))}
    </span>
  );
}

/* ───────────── Free-delivery meter with a riding bike ───────────── */

export function DeliveryBikeMeter({ progress, remaining }: { progress: number; remaining: number }) {
  const pct = Math.max(0, Math.min(100, progress));
  const unlocked = remaining <= 0;
  const wasUnlocked = useRef(unlocked);
  const [celebrate, setCelebrate] = useState(false);

  useEffect(() => {
    // Celebrate only the moment it becomes free, not when the drawer opens already unlocked
    if (unlocked && !wasUnlocked.current) {
      setCelebrate(true);
      const t = window.setTimeout(() => setCelebrate(false), 1400);
      wasUnlocked.current = true;
      return () => window.clearTimeout(t);
    }
    wasUnlocked.current = unlocked;
  }, [unlocked]);

  return (
    <div className="relative pt-5" aria-hidden="true">
      <div className="relative h-2 rounded-full bg-stone-200/70">
        <div
          className="absolute inset-y-0 left-0 w-full rounded-full bg-gradient-to-r from-[#0284C7] to-[#38BDF8] origin-left transition-transform duration-slow ease-standard"
          style={{ transform: `scaleX(${pct / 100})` }}
        />
        {/* dotted road ahead */}
        <div className="absolute inset-y-0 right-0 left-0 bg-[radial-gradient(circle,rgba(30,25,22,0.18)_1px,transparent_1.5px)] bg-[length:8px_8px] bg-center rounded-full -z-0" style={{ clipPath: `inset(0 0 0 ${pct}%)` }} />
      </div>
      <span
        className={`delivery-bike absolute -top-0.5 flex items-center justify-center w-7 h-7 -ml-3.5 rounded-full bg-white border border-[#CFE7FA] shadow-xs text-[#0284C7] transition-[left] duration-slow ease-standard ${unlocked ? "is-arrived" : ""}`}
        style={{ left: `${pct}%` }}
      >
        <Bike className="w-4 h-4" />
        {celebrate && <LeafBurst />}
      </span>
    </div>
  );
}

/* ───────────── Count-up for amounts that just changed (e.g. coupon savings) ───────────── */

export function CountUp({ value, prefix = "", duration = 700 }: { value: number; prefix?: string; duration?: number }) {
  const [shown, setShown] = useState(value);
  const from = useRef(0);
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setShown(value);
      return;
    }
    const start = performance.now();
    const a = from.current;
    let raf = 0;
    const step = (t: number) => {
      const k = Math.min(1, (t - start) / duration);
      const eased = 1 - Math.pow(1 - k, 3);
      setShown(Math.round(a + (value - a) * eased));
      if (k < 1) raf = requestAnimationFrame(step);
      else from.current = value;
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [value, duration]);
  return (
    <span className="tabular-nums">
      {prefix}
      {shown.toLocaleString("en-IN")}
    </span>
  );
}

/* ───────────── Coupon applied: the ticket gets torn/stamped ───────────── */

export function TicketStamp() {
  return (
    <span aria-hidden="true" className="ticket-stamp relative inline-flex w-8 h-8 shrink-0 items-center justify-center rounded-lg bg-[#0284C7] text-white">
      <Ticket className="w-4 h-4" />
    </span>
  );
}

/* ───────────── Place order: a parcel being taped shut ───────────── */

export function ParcelLoader() {
  return (
    <span aria-hidden="true" className="parcel-loader motion-status relative inline-flex w-5 h-5 items-center justify-center">
      <Package className="w-5 h-5" />
      <span className="parcel-tape" />
    </span>
  );
}

/* ───────────── Order placed: the bike rides off along a dotted road ───────────── */

export function DeliveryRide({ label = "Your parcel is on its way to being packed" }: { label?: string }) {
  return (
    <div className="relative mx-auto w-full max-w-xs h-10 mt-4" role="img" aria-label={label}>
      <span className="absolute left-0 right-0 bottom-2 h-px bg-[repeating-linear-gradient(90deg,#38BDF8_0_6px,transparent_6px_12px)]" />
      <span className="delivery-ride absolute bottom-2.5 left-0 text-[#0284C7]">
        <Bike className="w-7 h-7" aria-hidden="true" />
      </span>
    </div>
  );
}

/* ───────────── Message sent: a paper plane takes off ───────────── */

export function PaperPlane({ className = "" }: { className?: string }) {
  return (
    <span aria-hidden="true" className={`paper-plane inline-flex shrink-0 ${className}`}>
      <Send className="w-4 h-4" />
    </span>
  );
}
