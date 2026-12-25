/**
 * Database tests for the dashboard figures (today / last 7 days in India time, cancelled left out,
 * cash still to collect on COD orders, orders to confirm, low stock).
 *   TEST_DATABASE_URL=postgres://user:pass@127.0.0.1:5432/db npx vitest run src/__tests__/dashboard-stats.db.test.ts
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const URL = process.env.TEST_DATABASE_URL;
const d = URL ? describe : describe.skip;

d("Dashboard figures on PostgreSQL", () => {
  let stats: typeof import("../lib/dashboard-stats");
  let pool: NonNullable<ReturnType<typeof import("../lib/db").getDbPool>>;

  // 11:30 IST on 16 Dec 2026. Today (IST) began 15 Dec 18:30 UTC; the 7-day window began 9 Dec 18:30 UTC.
  const NOW = new Date("2026-12-16T06:00:00Z");

  async function order(
    id: string,
    createdAt: string,
    total: number,
    o: { status?: string; pay?: string; method?: string; archived?: boolean } = {}
  ) {
    await pool.query(
      `INSERT INTO orders (id, customer_name, shipping_address, subtotal, total_amount, payment_method, payment_status, order_status, created_at, archived_at)
       VALUES ($1, 'Dash Test', 'x', $2, $2, $3, $4, $5, $6, $7)`,
      [id, total, o.method ?? "Cash on Delivery", o.pay ?? "pending", o.status ?? "confirmed", createdAt, o.archived ? createdAt : null]
    );
  }

  const clean = async () => {
    await pool.query("DELETE FROM orders WHERE id LIKE 'DASH-%'");
    await pool.query("DELETE FROM products WHERE id LIKE 'dash-p-%'");
  };

  beforeAll(async () => {
    process.env.DATABASE_URL = URL;
    stats = await import("../lib/dashboard-stats");
    pool = (await import("../lib/db")).getDbPool()!;
    await clean();
  });
  afterAll(clean);

  it("counts today and the last 7 days on the India calendar, leaving out cancelled and archived orders", async () => {
    const before = await stats.getOrderFigures(pool, NOW);

    await order("DASH-1", "2026-12-15T19:00:00Z", 100); // 00:30 IST on 16 Dec: today (it is still 15 Dec in UTC)
    await order("DASH-2", "2026-12-15T18:00:00Z", 200); // 23:30 IST on 15 Dec: yesterday, inside the week
    await order("DASH-3", "2026-12-09T18:29:00Z", 400); // 23:59 IST on 9 Dec: just outside the week
    await order("DASH-4", "2026-12-09T18:30:00Z", 800); // 00:00 IST on 10 Dec: first moment of the week
    await order("DASH-5", "2026-12-16T01:00:00Z", 1000, { status: "cancelled" }); // cancelled: left out
    await order("DASH-6", "2026-12-16T01:00:00Z", 2000, { status: "Canceled" }); // legacy spelling: left out
    await order("DASH-7", "2026-12-16T01:00:00Z", 4000, { archived: true }); // archived: left out
    await order("DASH-8", "2026-12-16T05:00:00Z", 50, { method: "Razorpay", pay: "paid" }); // online, paid: counted

    const after = await stats.getOrderFigures(pool, NOW);
    expect(after.today.count - before.today.count).toBe(2); // DASH-1, DASH-8
    expect(after.today.value - before.today.value).toBe(150);
    expect(after.week.count - before.week.count).toBe(4); // DASH-1, 2, 4, 8
    expect(after.week.value - before.week.value).toBe(1150);
  });

  it("builds the chart from store days (India), oldest first, with the totals and latest orders", async () => {
    await order("DASH-31", "2026-12-15T19:00:00Z", 111); // 00:30 IST on 16 Dec
    await order("DASH-32", "2026-12-15T18:00:00Z", 222); // 23:30 IST on 15 Dec
    await order("DASH-33", "2026-12-16T01:00:00Z", 999, { status: "cancelled" });
    const f = await stats.getOrderFigures(pool, NOW);
    expect(f.daily).toHaveLength(14);
    expect(f.daily[13].day).toBe("2026-12-16");
    expect(f.daily[0].day).toBe("2026-12-03");
    const day = (k: string) => f.daily.find((x) => x.day === k)!;
    expect(day("2026-12-16").value).toBeGreaterThanOrEqual(111);
    expect(day("2026-12-15").value).toBeGreaterThanOrEqual(222);
    expect(f.totals.orders).toBeGreaterThanOrEqual(3);
    expect(f.totals.value).toBeGreaterThanOrEqual(333);
    expect(f.recent.length).toBeLessThanOrEqual(5);
    const times = f.recent.map((r) => Date.parse(r.createdAt));
    expect([...times].sort((a, b) => b - a)).toEqual(times);
    expect(f.recent[0].status).toBeTruthy();
  });

  it("counts orders waiting to be confirmed, including the old free-text spellings", async () => {
    const before = await stats.getOrderFigures(pool, NOW);
    await order("DASH-11", "2026-12-16T01:00:00Z", 10, { status: "placed" });
    await order("DASH-12", "2026-12-16T01:00:00Z", 10, { status: "Pending" });
    await order("DASH-13", "2026-12-16T01:00:00Z", 10, { status: "confirmed" });
    await order("DASH-14", "2026-12-16T01:00:00Z", 10, { status: "placed", archived: true });
    const after = await stats.getOrderFigures(pool, NOW);
    expect(after.toConfirm - before.toConfirm).toBe(2);
    expect(await stats.getToConfirmCount(pool)).toBe(after.toConfirm);
  });

  it("totals cash still to collect on unpaid, uncancelled cash-on-delivery orders only", async () => {
    const before = await stats.getOrderFigures(pool, NOW);
    await order("DASH-21", "2026-12-10T01:00:00Z", 300, { status: "shipped" }); // counts
    await order("DASH-22", "2026-12-10T01:00:00Z", 700, { status: "delivered" }); // delivered, cash not recorded: counts
    await order("DASH-23", "2026-12-10T01:00:00Z", 900, { status: "delivered", pay: "paid" }); // collected: no
    await order("DASH-24", "2026-12-10T01:00:00Z", 1100, { status: "cancelled" }); // cancelled: no
    await order("DASH-25", "2026-12-10T01:00:00Z", 1300, { method: "Razorpay", pay: "pending" }); // not COD: no
    await order("DASH-26", "2026-12-10T01:00:00Z", 1500, { pay: "failed" }); // failed payment: no
    await order("DASH-27", "2026-12-10T01:00:00Z", 1700, { archived: true }); // archived: no
    await order("DASH-28", "2026-12-10T01:00:00Z", 20, { status: "placed", pay: "Pending" }); // legacy casing: counts
    const after = await stats.getOrderFigures(pool, NOW);
    expect(after.codPending.count - before.codPending.count).toBe(3);
    expect(after.codPending.amount - before.codPending.amount).toBe(1020);
    expect(after.codPending.deliveredCount - before.codPending.deliveredCount).toBe(1);
    expect(after.codPending.deliveredAmount - before.codPending.deliveredAmount).toBe(700);
  });

  it("lists published products with 5 or fewer left, lowest first, and leaves out drafts and archived ones", async () => {
    const add = (id: string, stock: number, status = "Published", archived = false) =>
      pool.query(
        `INSERT INTO products (id, slug, name, price, stock, in_stock, status, archived_at) VALUES ($1, $1, $2, 100, $3, $4, $5, $6)`,
        [id, `Dash ${id}`, stock, stock > 0, status, archived ? new Date() : null]
      );
    await add("dash-p-out", 0);
    await add("dash-p-five", 5);
    await add("dash-p-six", 6);
    await add("dash-p-two", 2);
    await add("dash-p-draft", 1, "Draft");
    await add("dash-p-old", 1, "Published", true);

    const low = await stats.getLowStockFigures(pool);
    expect(low.limit).toBe(5);
    const ids = low.items.map((i) => i.id);
    expect(ids).toContain("dash-p-out");
    expect(ids).toContain("dash-p-two");
    expect(ids).toContain("dash-p-five");
    expect(ids).not.toContain("dash-p-six");
    expect(ids).not.toContain("dash-p-draft");
    expect(ids).not.toContain("dash-p-old");
    expect(ids.indexOf("dash-p-out")).toBeLessThan(ids.indexOf("dash-p-two"));
    expect(low.total).toBeGreaterThanOrEqual(3);
    expect(low.outOfStock).toBeGreaterThanOrEqual(1);
    expect(low.items.length).toBeLessThanOrEqual(stats.LOW_STOCK_LIST_SIZE);
  });

  it("marks a section forbidden when the role may not see it, and shows nothing invented", async () => {
    const res = await stats.getDashboardStats({ orders: false, inventory: false }, NOW);
    expect(res.orders).toEqual({ ok: false, reason: "forbidden" });
    expect(res.lowStock).toEqual({ ok: false, reason: "forbidden" });
    const all = await stats.getDashboardStats({ orders: true, inventory: true }, NOW);
    expect(all.timeZone).toBe("Asia/Kolkata");
    expect(all.orders.ok).toBe(true);
    expect(all.lowStock.ok).toBe(true);
  });
});
