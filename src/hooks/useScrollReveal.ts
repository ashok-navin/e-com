"use client";
import { useEffect, useRef } from "react";

/* Inline styles (src/hooks is outside Tailwind's content globs); motion tokens come from the CSS variables. */

/**
 * One-shot reveal for decorative content (section headers, eyebrows). Never use it on product grids,
 * prices or CTAs.
 *
 * The element is visible in the server HTML. After hydration it is hidden only if it is still entirely
 * below the fold, so nothing on screen ever flashes visible → hidden → visible. Under reduced motion,
 * or without IntersectionObserver, nothing is hidden.
 */
export function useScrollReveal<T extends HTMLElement = HTMLDivElement>(threshold = 0.12) {
  const ref = useRef<T>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (typeof IntersectionObserver === "undefined") return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const belowFold = el.getBoundingClientRect().top > window.innerHeight;
    if (!belowFold) return;

    el.style.opacity = "0";
    el.style.transform = "translateY(16px)";
    // Apply the transition on the next frame so the hide itself is instant.
    const frame = requestAnimationFrame(() => {
      // Longhands, so a transition-delay set by the caller (ScrollReveal delayMs) is kept.
      el.style.transitionProperty = "opacity, transform";
      el.style.transitionDuration = "var(--dur-slow)";
      el.style.transitionTimingFunction = "var(--ease-entrance)";
    });

    const reveal = () => {
      el.style.opacity = "";
      el.style.transform = "";
    };
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          reveal();
          observer.disconnect();
        }
      },
      { threshold, rootMargin: "0px 0px -30px 0px" }
    );
    observer.observe(el);

    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      reveal();
    };
  }, [threshold]);

  return ref;
}
