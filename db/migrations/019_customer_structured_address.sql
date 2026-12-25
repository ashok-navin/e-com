-- 019: structured profile address on the customer row, and two optional wholesale enquiry fields.
-- Every new column is nullable; existing rows are untouched and keep working.

-- 1. Account > Profile default shipping address, as parts (same fields and PIN rule as migration 011).
--    customers.address stays the single line (composed from the parts when they exist, free text for older rows).
ALTER TABLE customers
  ADD COLUMN IF NOT EXISTS address_line1    TEXT,
  ADD COLUMN IF NOT EXISTS address_landmark TEXT,
  ADD COLUMN IF NOT EXISTS address_city     TEXT,
  ADD COLUMN IF NOT EXISTS address_state    TEXT,
  ADD COLUMN IF NOT EXISTS address_pincode  TEXT;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'customers_address_pincode_format') THEN
    ALTER TABLE customers
      ADD CONSTRAINT customers_address_pincode_format
      CHECK (address_pincode IS NULL OR address_pincode ~ '^[1-9][0-9]{5}$');
  END IF;
END $$;

-- 2. Wholesale enquiry: "I would like a sample" checkbox and an optional free-text quantity.
--    NULL = the buyer was not asked (rows from before this migration).
ALTER TABLE wholesale_enquiries
  ADD COLUMN IF NOT EXISTS sample_requested BOOLEAN,
  ADD COLUMN IF NOT EXISTS quantity_note    VARCHAR(200);
