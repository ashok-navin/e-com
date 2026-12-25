"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type React from "react";
import { useReducedMotion } from "motion/react";
import { usePageVisible } from "@/hooks/useMotionBudget";

/**
 * Accessible autoplay for carousels (WCAG 2.2.2):
 * - never runs under prefers-reduced-motion (the pause/play control is hidden then),
 * - pauses while the tab is hidden, while a mouse hovers the carousel, and while keyboard focus is inside it,
 * - a visible pause/play control (`userPaused` / `togglePaused`) stops it until the visitor resumes it.
 * One timeout per slide (not an interval), so manual navigation restarts the countdown via `resetKey`.
 */
export function useCarouselAutoplay({
  intervalMs,
  onTick,
  resetKey,
}: {
  intervalMs: number;
  onTick: () => void;
  resetKey: number;
}) {
  const reduced = useReducedMotion();
  const pageVisible = usePageVisible();
  const [mounted, setMounted] = useState(false);
  const [userPaused, setUserPaused] = useState(false);
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);

  useEffect(() => setMounted(true), []);

  const tickRef = useRef(onTick);
  useEffect(() => {
    tickRef.current = onTick;
  });

  // Decided after hydration so the server HTML and the first client render match.
  const autoplayAllowed = mounted && reduced !== true;
  const running = autoplayAllowed && !userPaused && !hovered && !focused && pageVisible;

  useEffect(() => {
    if (!running) return;
    const timer = window.setTimeout(() => tickRef.current(), intervalMs);
    return () => window.clearTimeout(timer);
  }, [running, intervalMs, resetKey]);

  const togglePaused = useCallback(() => {
    if (userPaused) {
      // An explicit "play" overrides the hover/focus pause until the pointer or focus re-enters.
      setHovered(false);
      setFocused(false);
    }
    setUserPaused(!userPaused);
  }, [userPaused]);

  const containerProps = {
    onPointerEnter: (e: React.PointerEvent) => {
      if (e.pointerType === "mouse") setHovered(true);
    },
    onPointerLeave: (e: React.PointerEvent) => {
      if (e.pointerType === "mouse") setHovered(false);
    },
    onFocus: (e: React.FocusEvent) => {
      const target = e.target as HTMLElement;
      if (typeof target.matches === "function" && target.matches(":focus-visible")) setFocused(true);
    },
    onBlur: (e: React.FocusEvent<HTMLElement>) => {
      if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setFocused(false);
    },
  };

  return { running, autoplayAllowed, userPaused, togglePaused, containerProps };
}
