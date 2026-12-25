-- Migration 004: Phase 3 commerce correctness, order lifecycle, roles and audit.
-- Additive only: existing rows keep working; nothing is deleted.

-- ── Orders: ownership, idempotency, payment reference, archive, access token ──
ALTER TABLE orders ADD COLUMN IF NOT EXISTS customer_id VARCHAR(50);
ALTER TABLE orders ADD COLUMN IF NOT EXISTS idempotency_key VARCHAR(120);
ALTER TABLE orders ADD COLUMN IF NOT EXISTS razorpay_order_id VARCHAR(64);
ALTER TABLE orders ADD COLUMN IF NOT EXISTS razorpay_payment_id VARCHAR(64);
ALTER TABLE orders ADD COLUMN IF NOT EXISTS coupon_code VARCHAR(50);
ALTER TABLE orders ADD COLUMN IF NOT EXISTS archived_at TIMESTAMPTZ;
CREATE UNIQUE INDEX IF NOT EXISTS orders_idempotency_key_uidx ON orders (idempotency_key) WHERE idempotency_key IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS orders_razorpay_payment_uidx ON orders (razorpay_payment_id) WHERE razorpay_payment_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS orders_customer_id_idx ON orders (customer_id);
CREATE INDEX IF NOT EXISTS orders_customer_email_idx ON orders (LOWER(customer_email));
CREATE INDEX IF NOT EXISTS orders_created_at_idx ON orders (created_at DESC);

-- Normalise legacy free-text statuses to the lifecycle vocabulary (see src/lib/order-lifecycle.ts)
UPDATE orders SET order_status = 'processing' WHERE order_status IN ('Processing', 'Pending', 'pending');
UPDATE orders SET order_status = 'shipped' WHERE order_status = 'Shipped';
UPDATE orders SET order_status = 'delivered' WHERE order_status = 'Delivered';
UPDATE orders SET order_status = 'cancelled' WHERE order_status = 'Cancelled';
UPDATE orders SET payment_status = 'pending' WHERE payment_status = 'Pending';
UPDATE orders SET payment_status = 'paid' WHERE payment_status = 'Paid';
UPDATE orders SET payment_status = 'failed' WHERE payment_status = 'Failed';

ALTER TABLE order_items ADD COLUMN IF NOT EXISTS item_kind VARCHAR(20) NOT NULL DEFAULT 'product';

-- Every status change (who, when, from, to, note). Timestamps shown to customers come only from here.
CREATE TABLE IF NOT EXISTS order_status_history (
  id BIGSERIAL PRIMARY KEY,
  order_id VARCHAR(50) NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  from_status VARCHAR(30),
  to_status VARCHAR(30) NOT NULL,
  payment_status VARCHAR(30),
  note TEXT,
  actor VARCHAR(191) NOT NULL DEFAULT 'system',
  customer_visible BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS order_status_history_order_idx ON order_status_history (order_id, created_at);

-- Backfill one "placed" row for existing orders so every order has a history
INSERT INTO order_status_history (order_id, from_status, to_status, payment_status, note, actor, created_at)
SELECT o.id, NULL, o.order_status, o.payment_status, 'Imported from orders created before status history existed', 'system', COALESCE(o.created_at, NOW())
FROM orders o
WHERE NOT EXISTS (SELECT 1 FROM order_status_history h WHERE h.order_id = o.id);

-- ── Inventory: every stock change with a reason ──
CREATE TABLE IF NOT EXISTS inventory_movements (
  id BIGSERIAL PRIMARY KEY,
  item_kind VARCHAR(20) NOT NULL DEFAULT 'product',
  item_id VARCHAR(100) NOT NULL,
  change INT NOT NULL,
  stock_after INT,
  reason VARCHAR(40) NOT NULL,           -- order | cancel_restock | manual_adjustment | correction | return | initial
  note TEXT,
  order_id VARCHAR(50),
  actor VARCHAR(191) NOT NULL DEFAULT 'system',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS inventory_movements_item_idx ON inventory_movements (item_kind, item_id, created_at DESC);

ALTER TABLE products ADD COLUMN IF NOT EXISTS archived_at TIMESTAMPTZ;

-- ── Coupons: date window and usage limits ──
ALTER TABLE coupons ADD COLUMN IF NOT EXISTS max_discount NUMERIC(10,2);
ALTER TABLE coupons ADD COLUMN IF NOT EXISTS expires_at VARCHAR(40);
ALTER TABLE coupons ADD COLUMN IF NOT EXISTS applicable_categories TEXT;
ALTER TABLE coupons ADD COLUMN IF NOT EXISTS starts_at TIMESTAMPTZ;
ALTER TABLE coupons ADD COLUMN IF NOT EXISTS usage_limit INT;
ALTER TABLE coupons ADD COLUMN IF NOT EXISTS per_customer_limit INT;
ALTER TABLE coupons ADD COLUMN IF NOT EXISTS used_count INT NOT NULL DEFAULT 0;

CREATE TABLE IF NOT EXISTS coupon_redemptions (
  id BIGSERIAL PRIMARY KEY,
  coupon_code VARCHAR(50) NOT NULL,
  order_id VARCHAR(50) NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  customer_email VARCHAR(191),
  discount NUMERIC(10,2) NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (coupon_code, order_id)
);
CREATE INDEX IF NOT EXISTS coupon_redemptions_customer_idx ON coupon_redemptions (UPPER(coupon_code), LOWER(customer_email));

-- ── Admin users & roles (replaces the single admin_credentials row) ──
ALTER TABLE admin_users ADD COLUMN IF NOT EXISTS last_login_at TIMESTAMPTZ;
-- Bring over the existing single admin as the Owner (password hash is copied as-is)
INSERT INTO admin_users (name, email, password, role, status)
SELECT 'Owner', LOWER(c.email), c.password, 'owner', 'Active'
FROM admin_credentials c
WHERE NOT EXISTS (SELECT 1 FROM admin_users u WHERE LOWER(u.email) = LOWER(c.email))
ORDER BY c.id ASC
LIMIT 1;
-- Legacy role name from the old schema
UPDATE admin_users SET role = 'owner' WHERE role = 'super_admin';

-- Request-level audit trail of admin changes (who, when, what)
CREATE TABLE IF NOT EXISTS admin_audit_log (
  id BIGSERIAL PRIMARY KEY,
  actor_email VARCHAR(191) NOT NULL,
  actor_role VARCHAR(30),
  action VARCHAR(20) NOT NULL,           -- HTTP method or a named action
  target VARCHAR(255) NOT NULL,          -- API path / entity
  details JSONB,
  ip VARCHAR(64),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS admin_audit_log_created_idx ON admin_audit_log (created_at DESC);

-- ── Customers: saved addresses ──
CREATE TABLE IF NOT EXISTS customer_addresses (
  id VARCHAR(50) PRIMARY KEY,
  customer_id VARCHAR(50) NOT NULL,
  label VARCHAR(50),
  full_name VARCHAR(150) NOT NULL,
  phone VARCHAR(30) NOT NULL,
  address TEXT NOT NULL,
  is_default BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS customer_addresses_customer_idx ON customer_addresses (customer_id);

-- ── Spotlight is linked to a real product (its Add to Cart used a hard-coded product) ──
ALTER TABLE spotlight_product ADD COLUMN IF NOT EXISTS product_id VARCHAR(50);

-- ── Rate limiting shared across server processes ──
CREATE TABLE IF NOT EXISTS rate_limit_hits (
  bucket VARCHAR(200) NOT NULL,
  hit_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS rate_limit_hits_bucket_idx ON rate_limit_hits (bucket, hit_at);
