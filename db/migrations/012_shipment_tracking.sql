-- Migration 012: shipment tracking on orders.
-- Recorded by staff when an order is handed to a courier (all optional; NULL = not recorded).
-- Written only through src/lib/order-service.ts; shown to the customer on their order page and shipped email.
ALTER TABLE orders ADD COLUMN IF NOT EXISTS courier_name VARCHAR(80);
ALTER TABLE orders ADD COLUMN IF NOT EXISTS tracking_number VARCHAR(60);
ALTER TABLE orders ADD COLUMN IF NOT EXISTS tracking_url TEXT;
