-- Migration 013: per-coupon "show publicly" flag.
-- GET /api/coupons (no login) feeds the cart's "Available Offers" list. Until now it listed every
-- currently-offered coupon, including private codes (influencer, single-customer, win-back).
-- Only coupons with is_public = TRUE are listed from now on; applying a code by typing it is unchanged.
-- Existing coupons default to FALSE (private) so nothing is advertised until the owner opts in
-- (Admin > Coupons > Edit > "Show in cart offers (public)").
ALTER TABLE coupons ADD COLUMN IF NOT EXISTS is_public BOOLEAN NOT NULL DEFAULT FALSE;
