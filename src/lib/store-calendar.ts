/**
 * The store's calendar and the dashboard's one tunable number. Pure (no I/O), so client components can import it.
 * India has no daylight saving: the store day is a fixed UTC+05:30 offset.
 */
export const STORE_TIME_ZONE = "Asia/Kolkata";
export const IST_OFFSET_MS = 330 * 60_000;
export const DAY_MS = 24 * 60 * 60_000;

/** Products with this many units or fewer are listed on the dashboard ("5 or fewer left"). One place to change it. */
export const LOW_STOCK_LIMIT = 5;

/** Days shown in the order-value chart (the store's calendar days, today last). */
export const CHART_DAYS = 14;

/** Start (00:00 India time) of the store's calendar day that contains `now`, as a UTC instant. */
export function storeDayStart(now: Date): Date {
  const shifted = now.getTime() + IST_OFFSET_MS;
  return new Date(Math.floor(shifted / DAY_MS) * DAY_MS - IST_OFFSET_MS);
}

/** Calendar date (YYYY-MM-DD) of the store's day that starts at `dayStart`. */
export function storeDateKey(dayStart: Date): string {
  return new Date(dayStart.getTime() + IST_OFFSET_MS).toISOString().slice(0, 10);
}

/** Start of the 7-day window: today and the 6 days before it. */
export function storeWeekStart(now: Date): Date {
  return new Date(storeDayStart(now).getTime() - 6 * DAY_MS);
}
