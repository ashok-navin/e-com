-- Optional Tamil name and description for products and categories.
-- Nullable on purpose: the storefront falls back to the English name/description when empty.
ALTER TABLE products   ADD COLUMN IF NOT EXISTS name_ta        VARCHAR(255) DEFAULT NULL;
ALTER TABLE products   ADD COLUMN IF NOT EXISTS description_ta TEXT         DEFAULT NULL;
ALTER TABLE categories ADD COLUMN IF NOT EXISTS name_ta        VARCHAR(150) DEFAULT NULL;
ALTER TABLE categories ADD COLUMN IF NOT EXISTS description_ta TEXT         DEFAULT NULL;
