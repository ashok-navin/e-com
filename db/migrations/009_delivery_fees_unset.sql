-- Delivery fees and the free-shipping threshold are business decisions the client hasn't confirmed yet.
-- The baseline seeded placeholder amounts (499/40, 998/25, free from 999); remove those defaults so a new
-- store starts with delivery "not set up" (orders are refused until the owner enters real amounts in
-- Admin > Settings). Rows that still hold exactly the seeded placeholder set are cleared; any other values
-- were entered deliberately and are kept.

ALTER TABLE store_settings
  ALTER COLUMN tier1_max_amount DROP DEFAULT,
  ALTER COLUMN tier1_delivery_fee DROP DEFAULT,
  ALTER COLUMN tier2_max_amount DROP DEFAULT,
  ALTER COLUMN tier2_delivery_fee DROP DEFAULT,
  ALTER COLUMN free_shipping_min_amount DROP DEFAULT;

ALTER TABLE shipping_settings
  ALTER COLUMN tier1_max_amount DROP DEFAULT,
  ALTER COLUMN tier1_delivery_fee DROP DEFAULT,
  ALTER COLUMN tier2_max_amount DROP DEFAULT,
  ALTER COLUMN tier2_delivery_fee DROP DEFAULT,
  ALTER COLUMN free_shipping_min_amount DROP DEFAULT;

UPDATE store_settings
SET tier1_max_amount = NULL, tier1_delivery_fee = NULL, tier2_max_amount = NULL, tier2_delivery_fee = NULL, free_shipping_min_amount = NULL
WHERE tier1_max_amount = 499 AND tier1_delivery_fee = 40 AND tier2_max_amount = 998 AND tier2_delivery_fee = 25 AND free_shipping_min_amount = 999;

UPDATE shipping_settings
SET tier1_max_amount = NULL, tier1_delivery_fee = NULL, tier2_max_amount = NULL, tier2_delivery_fee = NULL, free_shipping_min_amount = NULL
WHERE tier1_max_amount = 499 AND tier1_delivery_fee = 40 AND tier2_max_amount = 998 AND tier2_delivery_fee = 25 AND free_shipping_min_amount = 999;
