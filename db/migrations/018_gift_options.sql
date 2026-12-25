-- Migration 018: gift options.
--  * orders.is_gift / orders.gift_message: the shopper marks an order as a gift at checkout and may add a
--    short message (max 200 characters, validated by src/lib/validation.ts). Written only by src/lib/order-service.ts.
--    Existing orders stay FALSE / NULL.
--  * products.is_gift_idea: store owner tag "Show as a gift idea" (Admin > Products). No product is tagged by default.
ALTER TABLE orders ADD COLUMN IF NOT EXISTS is_gift BOOLEAN DEFAULT FALSE;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS gift_message TEXT;
ALTER TABLE products ADD COLUMN IF NOT EXISTS is_gift_idea BOOLEAN NOT NULL DEFAULT FALSE;
