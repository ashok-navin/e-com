import { describe, expect, it } from "vitest";
import { LOW_STOCK_LIMIT, storeDayStart, storeWeekStart } from "../lib/store-calendar";

describe("Store day boundaries (India, Asia/Kolkata, UTC+05:30)", () => {
  it("starts the store's day at 00:00 IST, which is 18:30 UTC the evening before", () => {
    // 11:30 IST on 16 Dec -> day started 00:00 IST on 16 Dec = 15 Dec 18:30 UTC
    expect(storeDayStart(new Date("2026-12-16T06:00:00Z")).toISOString()).toBe("2026-12-15T18:30:00.000Z");
  });

  it("switches to the next store day at 18:30 UTC, not at UTC midnight", () => {
    expect(storeDayStart(new Date("2026-12-16T18:29:59Z")).toISOString()).toBe("2026-12-15T18:30:00.000Z");
    expect(storeDayStart(new Date("2026-12-16T18:30:00Z")).toISOString()).toBe("2026-12-16T18:30:00.000Z");
  });

  it("has no daylight-saving shift across the year", () => {
    expect(storeDayStart(new Date("2026-07-01T00:00:00Z")).toISOString()).toBe("2026-06-30T18:30:00.000Z");
  });

  it("makes the 7-day window today plus the 6 days before it", () => {
    expect(storeWeekStart(new Date("2026-12-16T06:00:00Z")).toISOString()).toBe("2026-12-09T18:30:00.000Z");
  });

  it("states the low-stock limit once (5)", () => {
    expect(LOW_STOCK_LIMIT).toBe(5);
  });
});
