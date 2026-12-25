-- Migration 003: deactivate coupons that older builds seeded automatically from the previous
-- (Ilai Organics) codebase. They were never configured by Dr Beppy's but were redeemable at checkout.
-- Only the exact auto-seeded rows are touched; rows are kept (not deleted) for order history.
UPDATE coupons
SET status = 'Inactive', updated_at = CURRENT_TIMESTAMP
WHERE (id, UPPER(code)) IN (('coup-1', 'ILAI50'), ('coup-2', 'ORGANIC10'), ('coup-3', 'FESTIVE100'))
  AND status <> 'Inactive';
