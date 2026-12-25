/**
 * Motion tokens for the `motion` library: the single source for durations, easings and springs.
 * CSS equivalents live in globals.css (:root --dur-* / --ease-*) and tailwind.config.ts
 * (duration-fast, ease-entrance, animate-enter, ...). Animate only transform and opacity.
 */
export const DURATION = {
  instant: 0.1,
  fast: 0.18,
  base: 0.28,
  slow: 0.45,
} as const;

export const EASE = {
  standard: [0.2, 0, 0, 1] as [number, number, number, number],
  entrance: [0.16, 1, 0.3, 1] as [number, number, number, number],
  exit: [0.4, 0, 1, 1] as [number, number, number, number],
};

export const SPRING = {
  /** Badge count bounce, heart pop */
  snappy: { type: "spring" as const, stiffness: 500, damping: 30 },
  /** Drawers, list re-flow */
  gentle: { type: "spring" as const, stiffness: 220, damping: 26 },
};

/** Stagger for grids and lists: 40 ms per item, capped so a list never takes longer than about 240 ms. */
export function staggerDelay(index: number): number {
  return Math.min(index, 6) * 0.04;
}

export const fadeUp = {
  initial: { opacity: 0, y: 8 },
  animate: { opacity: 1, y: 0, transition: { duration: DURATION.base, ease: EASE.entrance } },
  exit: { opacity: 0, y: 8, transition: { duration: DURATION.fast, ease: EASE.exit } },
};

export const fadeScale = {
  initial: { opacity: 0, scale: 0.96 },
  animate: { opacity: 1, scale: 1, transition: { duration: DURATION.base, ease: EASE.entrance } },
  exit: { opacity: 0, scale: 0.96, transition: { duration: DURATION.fast, ease: EASE.exit } },
};
