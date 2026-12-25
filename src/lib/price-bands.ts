/**
 * Price bands for the shop filter, computed from the real prices of the products on sale (never fixed or invented).
 *
 * Cut points start at the quartiles of the prices, are rounded to a clean number
 * (e.g. 340 -> 350, 1234 -> 1000), and any band that would be empty is merged away. Every band returned therefore
 * contains at least one product. A band is `min <= price < max` (`max` is null for the top band).
 * Fewer than 2 products, or all products at one price, give no bands (the filter is hidden).
 */
export interface PriceBand {
  min: number;
  /** Exclusive upper limit; null = no upper limit */
  max: number | null;
  count: number;
}

const MAX_BANDS = 4;

/** Rounds to a clean number: nearest 50 for 3 digits, 500 for 4 digits, 5 below 100. */
export function roundToCleanNumber(n: number): number {
  if (!Number.isFinite(n) || n <= 0) return 0;
  if (n < 20) return Math.round(n);
  if (n < 100) return Math.round(n / 5) * 5;
  const step = Math.pow(10, Math.floor(Math.log10(n))) / 2; // 100-999 -> nearest 50, 1000-9999 -> nearest 500
  return Math.round(n / step) * step;
}

function quantile(sorted: number[], q: number): number {
  const pos = (sorted.length - 1) * q;
  const lo = Math.floor(pos);
  const hi = Math.ceil(pos);
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (pos - lo);
}

export function computePriceBands(prices: number[]): PriceBand[] {
  const clean = prices.filter((p) => Number.isFinite(p) && p > 0).sort((a, b) => a - b);
  if (clean.length < 2) return [];
  const lowest = clean[0];
  const highest = clean[clean.length - 1];
  if (lowest === highest) return [];

  // Candidate cut points: rounded quartiles that fall strictly inside the price range
  const wanted = Math.min(MAX_BANDS, clean.length);
  const cuts: number[] = [];
  for (let i = 1; i < wanted; i++) {
    const cut = roundToCleanNumber(quantile(clean, i / wanted));
    if (cut > lowest && cut <= highest && !cuts.includes(cut)) cuts.push(cut);
  }
  cuts.sort((a, b) => a - b);

  const bandsFor = (c: number[]): PriceBand[] => {
    const edges: (number | null)[] = [0, ...c, null];
    const out: PriceBand[] = [];
    for (let i = 0; i < edges.length - 1; i++) {
      const min = edges[i] as number;
      const max = edges[i + 1];
      const count = clean.filter((p) => p >= min && (max === null || p < max)).length;
      out.push({ min, max, count });
    }
    return out;
  };

  // Drop cut points until no band is empty (the empty band merges into its neighbour)
  let bands = bandsFor(cuts);
  while (bands.some((b) => b.count === 0)) {
    const emptyIndex = bands.findIndex((b) => b.count === 0);
    // The empty band's upper cut is removed (or the last cut when the top band is empty)
    cuts.splice(Math.min(emptyIndex, cuts.length - 1), 1);
    bands = bandsFor(cuts);
  }
  return bands.length >= 2 ? bands : [];
}

/** Parses ?min= / ?max= (whole rupees). Returns null when neither is a usable number. */
export function parsePriceRange(minRaw: unknown, maxRaw: unknown): { min: number; max: number | null } | null {
  const num = (v: unknown): number | null => {
    const s = Array.isArray(v) ? v[0] : v;
    if (typeof s !== "string" || !/^\d{1,7}$/.test(s.trim())) return null;
    return Number(s.trim());
  };
  const min = num(minRaw);
  const max = num(maxRaw);
  if (min === null && max === null) return null;
  const lo = min ?? 0;
  if (max !== null && max <= lo) return null;
  return { min: lo, max };
}

export function priceInRange(price: number, range: { min: number; max: number | null }): boolean {
  return price >= range.min && (range.max === null || price < range.max);
}
