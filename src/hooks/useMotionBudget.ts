"use client";

import { useEffect, useState } from "react";
import { useReducedMotion } from "motion/react";

/**
 * "full": all motion. "reduced": essential transitions only (no particles, confetti or autoplay).
 * Reduced when the visitor prefers reduced motion, has Data Saver on, or the device is low-powered.
 */
export function useMotionBudget(): "full" | "reduced" {
  const prefersReduced = useReducedMotion();
  const [lowPower, setLowPower] = useState(false);

  useEffect(() => {
    const nav = navigator as Navigator & {
      connection?: { saveData?: boolean };
      deviceMemory?: number;
    };
    const saveData = Boolean(nav.connection?.saveData);
    const weakCpu = typeof nav.hardwareConcurrency === "number" && nav.hardwareConcurrency <= 4;
    const lowMemory = typeof nav.deviceMemory === "number" && nav.deviceMemory <= 4;
    setLowPower(saveData || (weakCpu && lowMemory));
  }, []);

  return prefersReduced || lowPower ? "reduced" : "full";
}

/** Pauses autoplay while the tab is hidden; returns true while the document is visible. */
export function usePageVisible(): boolean {
  const [visible, setVisible] = useState(true);
  useEffect(() => {
    const update = () => setVisible(document.visibilityState === "visible");
    update();
    document.addEventListener("visibilitychange", update);
    return () => document.removeEventListener("visibilitychange", update);
  }, []);
  return visible;
}
