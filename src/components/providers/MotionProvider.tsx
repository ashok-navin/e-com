"use client";

import React from "react";
import { LazyMotion, MotionConfig } from "motion/react";

// The animation features are fetched after hydration; until then `m.*` elements render their final state.
const loadFeatures = () => import("@/lib/motion-features").then((mod) => mod.default);

/**
 * App-wide motion settings.
 * - reducedMotion="user": transform animations are dropped for visitors who prefer reduced motion.
 * - LazyMotion loads the animation features lazily, keeping the first-load bundle small; components use `m.*` (not `motion.*`).
 */
export function MotionProvider({ children }: { children: React.ReactNode }) {
  return (
    <LazyMotion features={loadFeatures} strict>
      <MotionConfig reducedMotion="user">{children}</MotionConfig>
    </LazyMotion>
  );
}
