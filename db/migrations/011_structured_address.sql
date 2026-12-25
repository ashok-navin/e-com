-- Structured delivery address (house/street, landmark, city, state, PIN code).
--
-- The existing single-line text columns stay and are still written for every new order /
-- saved address (composed from the parts), so every reader that predates this migration keeps
-- working. The new columns are nullable: rows created before this migration have only the text.

ALTER TABLE orders
  ADD COLUMN IF NOT EXISTS shipping_line1    TEXT,
  ADD COLUMN IF NOT EXISTS shipping_landmark TEXT,
  ADD COLUMN IF NOT EXISTS shipping_city     TEXT,
  ADD COLUMN IF NOT EXISTS shipping_state    TEXT,
  ADD COLUMN IF NOT EXISTS shipping_pincode  TEXT;

ALTER TABLE customer_addresses
  ADD COLUMN IF NOT EXISTS line1    TEXT,
  ADD COLUMN IF NOT EXISTS landmark TEXT,
  ADD COLUMN IF NOT EXISTS city     TEXT,
  ADD COLUMN IF NOT EXISTS state    TEXT,
  ADD COLUMN IF NOT EXISTS pincode  TEXT;

-- An Indian PIN code is six digits and never starts with 0 (same rule as src/lib/indian-address.ts).
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'orders_shipping_pincode_format') THEN
    ALTER TABLE orders
      ADD CONSTRAINT orders_shipping_pincode_format
      CHECK (shipping_pincode IS NULL OR shipping_pincode ~ '^[1-9][0-9]{5}$');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'customer_addresses_pincode_format') THEN
    ALTER TABLE customer_addresses
      ADD CONSTRAINT customer_addresses_pincode_format
      CHECK (pincode IS NULL OR pincode ~ '^[1-9][0-9]{5}$');
  END IF;
END $$;

-- Couriers and support look orders up by PIN code.
CREATE INDEX IF NOT EXISTS idx_orders_shipping_pincode ON orders (shipping_pincode) WHERE shipping_pincode IS NOT NULL;
