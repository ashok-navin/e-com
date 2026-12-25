"use client";

import React, { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";

/**
 * A soft brand ring that trails the normal cursor on desktop (the system cursor stays visible, so
 * text selection, precision and accessibility are unaffected). It grows over links and buttons,
 * shows "View" over product photos and "Drag" over the hero slider (data-cursor="view" | "drag"),
 * and a click releases a tiny burst of neem leaves. Off on touch devices, on admin pages and under
 * reduced motion. Only its own fixed element is moved (transform), never page content.
 */
const INTERACTIVE = 'a, button, [role="button"], [role="tab"], label, select, summary';
type Mode = "idle" | "hover" | "view" | "drag";

export function BrandCursor() {
  const pathname = usePathname();
  const ringRef = useRef<HTMLDivElement>(null);
  const [enabled, setEnabled] = useState(false);
  const [mode, setMode] = useState<Mode>("idle");
  const [visible, setVisible] = useState(false);
  const [bursts, setBursts] = useState<{ id: number; x: number; y: number }[]>([]);
  const isAdmin = pathname?.startsWith("/admin");

  useEffect(() => {
    const fine = window.matchMedia("(hover: hover) and (pointer: fine)");
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setEnabled(fine.matches && !reduce.matches);
    update();
    fine.addEventListener("change", update);
    reduce.addEventListener("change", update);
    return () => {
      fine.removeEventListener("change", update);
      reduce.removeEventListener("change", update);
    };
  }, []);

  useEffect(() => {
    if (!enabled || isAdmin) return;
    let x = -100, y = -100, rx = -100, ry = -100;
    let raf = 0;
    const tick = () => {
      rx += (x - rx) * 0.2;
      ry += (y - ry) * 0.2;
      if (ringRef.current) ringRef.current.style.transform = `translate3d(${rx}px, ${ry}px, 0)`;
      raf = Math.abs(x - rx) + Math.abs(y - ry) > 0.2 ? requestAnimationFrame(tick) : 0;
    };
    const kick = () => {
      if (!raf) raf = requestAnimationFrame(tick);
    };
    const onMove = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") return;
      x = e.clientX;
      y = e.clientY;
      setVisible(true);
      kick();
    };
    const onOver = (e: PointerEvent) => {
      const t = e.target as Element | null;
      const tagged = t?.closest?.("[data-cursor]")?.getAttribute("data-cursor");
      if (tagged === "view" || tagged === "drag") setMode(tagged);
      else if (t?.closest?.("input, textarea, [contenteditable='true']")) setMode("idle");
      else setMode(t?.closest?.(INTERACTIVE) ? "hover" : "idle");
    };
    const onDown = (e: PointerEvent) => {
      if (e.pointerType !== "mouse" || e.button !== 0) return;
      const id = performance.now();
      setBursts((b) => [...b.slice(-3), { id, x: e.clientX, y: e.clientY }]);
      window.setTimeout(() => setBursts((b) => b.filter((p) => p.id !== id)), 900);
    };
    const onLeave = () => setVisible(false);
    window.addEventListener("pointermove", onMove, { passive: true });
    window.addEventListener("pointerover", onOver, { passive: true });
    window.addEventListener("pointerdown", onDown, { passive: true });
    document.documentElement.addEventListener("pointerleave", onLeave);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerover", onOver);
      window.removeEventListener("pointerdown", onDown);
      document.documentElement.removeEventListener("pointerleave", onLeave);
    };
  }, [enabled, isAdmin]);

  if (!enabled || isAdmin) return null;

  return (
    <div aria-hidden="true" className="pointer-events-none fixed inset-0 z-[9999]">
      <div ref={ringRef} className="absolute left-0 top-0" style={{ transform: "translate3d(-100px,-100px,0)" }}>
        <div className={`brand-cursor-ring mode-${mode} ${visible ? "is-visible" : ""}`}>
          {(mode === "view" || mode === "drag") && <span className="brand-cursor-label">{mode === "view" ? "View" : "Drag"}</span>}
        </div>
      </div>
      {bursts.map((b) => (
        <span key={b.id} className="brand-cursor-burst" style={{ left: b.x, top: b.y }}>
          {Array.from({ length: 6 }, (_, i) => (
            <span key={i} className="leaf-burst-leaf" style={{ ["--a" as string]: `${i * 60 + 15}deg`, ["--d" as string]: "22px" }}>
              <svg viewBox="0 0 10 16" width="7" height="11">
                <path d="M5 0C9 4 9 11 5 16C1 11 1 4 5 0Z" fill={i % 2 ? "#2F6B3A" : "#38BDF8"} />
              </svg>
            </span>
          ))}
        </span>
      ))}
    </div>
  );
}
