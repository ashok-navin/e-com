import crypto from "crypto";
import pg from "pg";

/**
 * Seeds the disposable E2E database: two admin accounts with a fresh random password (kept only in
 * this run's memory), enough stock on the test product, and no leftover E2E customer.
 */
export const E2E = {
  ownerEmail: "e2e-owner@example.test",
  staffEmail: "e2e-staff@example.test",
  productId: "db-prod-1",
};

function scryptHash(plain: string): string {
  const salt = crypto.randomBytes(16);
  return `scrypt$${salt.toString("hex")}$${crypto.scryptSync(plain, salt, 64).toString("hex")}`;
}

export default async function globalSetup() {
  const client = new pg.Client({ connectionString: process.env.E2E_DATABASE_URL });
  await client.connect();
  try {
    const password = crypto.randomBytes(18).toString("base64url");
    process.env.E2E_ADMIN_PASSWORD = password;

    await client.query("DELETE FROM admin_users WHERE email IN ($1, $2)", [E2E.ownerEmail, E2E.staffEmail]);
    await client.query(
      `INSERT INTO admin_users (name, email, password, role, status) VALUES
        ('E2E Owner', $1, $3, 'owner', 'Active'), ('E2E Staff', $2, $4, 'order_staff', 'Active')`,
      [E2E.ownerEmail, E2E.staffEmail, scryptHash(password), scryptHash(password)]
    );
    // Test-only delivery amounts for the disposable database (a new store has none, which blocks checkout)
    await client.query("INSERT INTO shipping_settings (id, tier1_max_amount, tier1_delivery_fee, tier2_max_amount, tier2_delivery_fee, free_shipping_min_amount, updated_at) VALUES (1, 500, 50, 999, 30, 1000, NOW()) ON CONFLICT (id) DO UPDATE SET tier1_max_amount = 500, tier1_delivery_fee = 50, tier2_max_amount = 999, tier2_delivery_fee = 30, free_shipping_min_amount = 1000");
    await client.query("UPDATE products SET stock = 50, in_stock = TRUE, status = 'Published' WHERE id = $1", [E2E.productId]);
    // Old test buyers (each run uses its own address and number)
    await client.query("DELETE FROM customers WHERE lower(email) LIKE 'e2e-buyer-%@example.test'");
    await client.query("DELETE FROM rate_limit_hits").catch(() => undefined);
  } finally {
    await client.end();
  }
}
