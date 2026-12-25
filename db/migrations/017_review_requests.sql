-- Migration 017: review requests after delivery.
-- 1) Order-linked reviews: a review written from the customer's order page records the order and product,
--    and the database allows only one review per product per order.
-- 2) The notification engine gets a 'review' reminder category (off until the owner configures and enables it).
ALTER TABLE reviews ADD COLUMN IF NOT EXISTS order_id VARCHAR(50) DEFAULT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS uq_reviews_order_product ON reviews (order_id, product_id) WHERE order_id IS NOT NULL;

ALTER TABLE notification_schedule DROP CONSTRAINT IF EXISTS notification_schedule_category_check;
ALTER TABLE notification_schedule ADD CONSTRAINT notification_schedule_category_check
  CHECK (category IN ('cart', 'interest', 'repeat', 'review', 'campaign'));

ALTER TABLE notification_preference DROP CONSTRAINT IF EXISTS notification_preference_category_check;
ALTER TABLE notification_preference ADD CONSTRAINT notification_preference_category_check
  CHECK (category IN ('cart', 'interest', 'repeat', 'review'));
