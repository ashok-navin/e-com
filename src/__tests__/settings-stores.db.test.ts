/**
 * Settings stores on PostgreSQL (Phase 6). These saves used to bundle CREATE TABLE with a parameterised
 * INSERT in one query, which PostgreSQL rejects, so they silently failed.
 *
 *   TEST_DATABASE_URL=postgres://user:pass@127.0.0.1:5433/postgres npx vitest run src/__tests__/settings-stores.db.test.ts
 */
import { beforeAll, describe, expect, it } from "vitest";

const URL = process.env.TEST_DATABASE_URL;
const d = URL ? describe : describe.skip;

d("Settings stores on PostgreSQL", () => {
  let pool: NonNullable<ReturnType<typeof import("../lib/db").getDbPool>>;
  beforeAll(async () => {
    process.env.DATABASE_URL = URL;
    pool = (await import("../lib/db")).getDbPool()!;
  });

  it("saves delivery tiers to shipping_settings", async () => {
    const s = await import("../lib/store-settings");
    await s.updateStoreSettingsInDb({ tier1MaxAmount: 451, tier1DeliveryFee: 41, tier2MaxAmount: 901, tier2DeliveryFee: 21, freeShippingMinAmount: 1201 });
    const row = (await pool.query("SELECT * FROM shipping_settings WHERE id = 1")).rows[0];
    expect(row).toMatchObject({ tier1_max_amount: 451, tier1_delivery_fee: 41, tier2_max_amount: 901, tier2_delivery_fee: 21, free_shipping_min_amount: 1201 });
    const read = await s.getStoreSettingsFromDb();
    expect(read.freeShippingMinAmount).toBe(1201);
  });

  it("saves the Everyday Needs heading", async () => {
    const e = await import("../lib/everyday-needs-store");
    const current = await e.getEverydayNeedsFromDb();
    await e.saveEverydayNeedsToDb({ ...current, sectionHeading: "Test heading 6", sectionSubtitle: "Test subtitle 6" });
    const row = (await pool.query("SELECT section_heading, section_subtitle FROM everyday_needs_settings WHERE id = 1")).rows[0];
    expect(row).toEqual({ section_heading: "Test heading 6", section_subtitle: "Test subtitle 6" });
  });

  it("stores the hide-empty-categories setting (default ON, can be turned OFF)", async () => {
    const s = await import("../lib/store-settings");
    await s.updateStoreSettingsInDb({ storeName: "Dr Beppy's" });
    expect((await s.getStoreSettingsFromDb()).hideEmptyCategories).toBe(true);
    await s.updateStoreSettingsInDb({ hideEmptyCategories: false });
    expect((await s.getStoreSettingsFromDb()).hideEmptyCategories).toBe(false);
    expect((await pool.query("SELECT hide_empty_categories FROM store_settings WHERE id = 1")).rows[0].hide_empty_categories).toBe(false);
    await s.updateStoreSettingsInDb({ hideEmptyCategories: true });
    expect((await s.getStoreSettingsFromDb()).hideEmptyCategories).toBe(true);
  });
});
