-- Migration 005 (catalogue): supporting indexes for archive / hard-delete checks and inventory history.
-- Additive and idempotent only. All columns used by Phase 3 catalogue features already exist (migration 004:
-- products.archived_at, spotlight_product.product_id, coupons.starts_at / usage_limit / per_customer_limit /
-- used_count, inventory_movements).

-- "Has this product ever been ordered?" (hard delete is only allowed for never-ordered products)
CREATE INDEX IF NOT EXISTS order_items_product_id_idx ON order_items (product_id);

-- Storefront queries skip archived products
CREATE INDEX IF NOT EXISTS products_archived_at_idx ON products (archived_at);

-- Coupon redemption counts by code (delete guard / admin usage display)
CREATE INDEX IF NOT EXISTS coupon_redemptions_code_idx ON coupon_redemptions (UPPER(coupon_code));
