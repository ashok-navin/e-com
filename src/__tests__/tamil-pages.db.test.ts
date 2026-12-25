/**
 * Wholesale enquiry: optional sample checkbox and free-text quantity are stored with the enquiry and shown to the
 * admin (migration 019). Profile address: the structured default address is validated and stored on the customer row.
 *
 *   TEST_DATABASE_URL=postgres://user:pass@127.0.0.1:5433/db npx vitest run src/__tests__/tamil-pages.db.test.ts
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { NextRequest } from "next/server";

const URL = process.env.TEST_DATABASE_URL;
const d = URL ? describe : describe.skip;

d("wholesale enquiry sample and quantity note", () => {
  let pool: NonNullable<ReturnType<typeof import("../lib/db").getDbPool>>;
  let route: typeof import("../app/api/wholesale/route");
  let adminCookie: string;
  const email = "tamil-pages-wholesale@example.test";

  const post = (body: unknown, ip: string) =>
    route.POST(
      new NextRequest("http://localhost/api/wholesale", {
        method: "POST",
        headers: { "content-type": "application/json", "x-forwarded-for": ip },
        body: JSON.stringify(body),
      })
    );
  const adminList = async () => {
    const res = await route.GET(new NextRequest("http://localhost/api/wholesale", { headers: { cookie: adminCookie } }));
    expect(res.status).toBe(200);
    return (await res.json()).enquiries as Array<Record<string, unknown>>;
  };

  beforeAll(async () => {
    process.env.DATABASE_URL = URL;
    pool = (await import("../lib/db")).getDbPool()!;
    route = await import("../app/api/wholesale/route");
    const session = await import("../lib/session");
    adminCookie = `${session.ADMIN_COOKIE}=${session.createToken("admin", "owner-1", "owner@example.test", "owner")}`;
    await pool.query("DELETE FROM wholesale_enquiries WHERE email = $1", [email]);
  });

  afterAll(async () => {
    await pool.query("DELETE FROM wholesale_enquiries WHERE email = $1", [email]);
  });

  it("stores a ticked sample box and the quantity note, and the admin list returns them", async () => {
    const res = await post(
      { name: "Buyer One", email, productsInterested: "Neem wood comb", quantityRange: "100 – 500 units", quantityNote: "  about 250   pieces ", sampleRequested: true },
      "10.20.0.1"
    );
    expect(res.status).toBe(201);
    const row = (await pool.query("SELECT sample_requested, quantity_note, quantity_range FROM wholesale_enquiries WHERE email = $1", [email])).rows[0];
    expect(row.sample_requested).toBe(true);
    expect(row.quantity_note).toBe("about 250 pieces");
    expect(row.quantity_range).toBe("100 – 500 units");

    const listed = (await adminList()).find((e) => e.email === email);
    expect(listed).toMatchObject({ sampleRequested: true, quantityNote: "about 250 pieces" });
  });

  it("keeps both fields optional: an enquiry without them is saved with no sample and no note", async () => {
    const res = await post({ name: "Buyer Two", email, quantityRange: "Under 100 units" }, "10.20.0.2");
    expect(res.status).toBe(201);
    const rows = (await pool.query("SELECT sample_requested, quantity_note FROM wholesale_enquiries WHERE email = $1 ORDER BY created_at DESC LIMIT 1", [email])).rows;
    expect(rows[0].sample_requested).toBe(false);
    expect(rows[0].quantity_note).toBeNull();
  });

  it("only a literal true counts as a sample request, and the note is cut to the column size", async () => {
    await post({ name: "Buyer Three", email, sampleRequested: "yes", quantityNote: "n".repeat(500) }, "10.20.0.3");
    const row = (await pool.query("SELECT sample_requested, quantity_note FROM wholesale_enquiries WHERE email = $1 AND name = 'Buyer Three'", [email])).rows[0];
    expect(row.sample_requested).toBe(false);
    expect(row.quantity_note).toHaveLength(200);
  });

  it("old rows (columns NULL) still read back without the new fields", async () => {
    await pool.query("INSERT INTO wholesale_enquiries (id, name, email, status) VALUES ('wh-tp-old', 'Old Buyer', $1, 'New')", [email]);
    const old = (await adminList()).find((e) => e.id === "wh-tp-old");
    expect(old).toBeDefined();
    expect(old!.sampleRequested).toBeUndefined();
    expect(old!.quantityNote).toBeUndefined();
  });

  it("still requires name and email", async () => {
    expect((await post({ name: "", email: "" }, "10.20.0.4")).status).toBe(400);
  });
});

d("profile default address", () => {
  let pool: NonNullable<ReturnType<typeof import("../lib/db").getDbPool>>;
  let route: typeof import("../app/api/customers/route");
  let cookie: string;
  const id = "cust-tamil-pages-1";
  const good = { line1: "12 Test Street", landmark: "Near Test Park", city: "Chennai", state: "Tamil Nadu", pincode: "600001" };

  const put = (body: unknown) =>
    route.PUT(
      new NextRequest("http://localhost/api/customers", {
        method: "PUT",
        headers: { "content-type": "application/json", cookie },
        body: JSON.stringify(body),
      })
    );
  const row = async () => (await pool.query("SELECT * FROM customers WHERE id = $1", [id])).rows[0];

  beforeAll(async () => {
    process.env.DATABASE_URL = URL;
    pool = (await import("../lib/db")).getDbPool()!;
    route = await import("../app/api/customers/route");
    const session = await import("../lib/session");
    cookie = `${session.CUSTOMER_COOKIE}=${session.createToken("customer", id, "tamil-pages@example.test")}`;
    await pool.query("DELETE FROM customers WHERE id = $1", [id]);
    await pool.query(
      "INSERT INTO customers (id, name, email, phone, address, status, joined_date) VALUES ($1, 'Old Customer', 'tamil-pages@example.test', '9876543210', 'Door 5, Old Street, Madurai 625001', 'New', 'today')",
      [id]
    );
  });

  afterAll(async () => {
    await pool.query("DELETE FROM customers WHERE id = $1", [id]);
  });

  it("an old free-text address is untouched when only the name changes, and parts stay empty", async () => {
    const res = await put({ id, name: "New Name", phone: "9876543210" });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.customer.address).toBe("Door 5, Old Street, Madurai 625001");
    expect(body.customer.addressParts).toBeUndefined();
    const r = await row();
    expect(r.name).toBe("New Name");
    expect(r.address_line1).toBeNull();
  });

  it("rejects an invalid structured address with the same messages as checkout", async () => {
    const bad = await put({ id, addressParts: { ...good, pincode: "012345" } });
    expect(bad.status).toBe(400);
    expect((await bad.json()).error).toBe("Please enter a valid 6-digit PIN code.");
    const noState = await put({ id, addressParts: { ...good, state: "" } });
    expect(noState.status).toBe(400);
    expect((await row()).address).toBe("Door 5, Old Street, Madurai 625001");
  });

  it("saves the structured address, composes the single-line address and returns the parts", async () => {
    const res = await put({ id, addressParts: { ...good, line1: "  12  Test Street " } });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.customer.addressParts).toEqual(good);
    expect(body.customer.address).toBe("12 Test Street, Near Test Park, Chennai, Tamil Nadu - 600001");
    const r = await row();
    expect([r.address_line1, r.address_landmark, r.address_city, r.address_state, r.address_pincode]).toEqual([
      "12 Test Street",
      "Near Test Park",
      "Chennai",
      "Tamil Nadu",
      "600001",
    ]);
  });

  it("the database refuses a malformed PIN code even if the API were bypassed", async () => {
    await expect(pool.query("UPDATE customers SET address_pincode = '012345' WHERE id = $1", [id])).rejects.toThrow();
  });

  it("clears the structured address when asked to", async () => {
    const res = await put({ id, addressParts: null });
    expect(res.status).toBe(200);
    const r = await row();
    expect(r.address).toBe("");
    expect(r.address_line1).toBeNull();
    expect(r.address_pincode).toBeNull();
  });

  it("a customer cannot change another customer's address", async () => {
    const res = await put({ id: "cust-someone-else", addressParts: good });
    expect(res.status).toBe(401);
  });
});
