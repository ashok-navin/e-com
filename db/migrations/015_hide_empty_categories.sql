-- Migration 015: storefront setting "Hide categories with no products" (Admin > Settings).
-- ON by default: categories (and category tiles) with no published products are not linked from the
-- storefront. Their direct /category/<slug> URL still works. Turn OFF to list every published category.
ALTER TABLE store_settings ADD COLUMN IF NOT EXISTS hide_empty_categories BOOLEAN NOT NULL DEFAULT TRUE;
