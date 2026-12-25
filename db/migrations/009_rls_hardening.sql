-- Migration 009: Lock down legacy notification_settings RLS and move checkout feedback to PostgreSQL.
-- Forward-only and additive only; safe on existing databases.

-- 1. Enable RLS on legacy notification_settings table from 001_baseline.sql
ALTER TABLE public.notification_settings ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS admin_manage_notification_settings ON public.notification_settings;
CREATE POLICY admin_manage_notification_settings ON public.notification_settings
  FOR ALL
  USING (public.is_admin_user())
  WITH CHECK (public.is_admin_user());

-- 2. Move checkout_feedback runtime state from local JSON into PostgreSQL
CREATE TABLE IF NOT EXISTS public.checkout_feedback (
  id VARCHAR(64) PRIMARY KEY,
  reasons JSONB NOT NULL DEFAULT '[]'::jsonb,
  other TEXT NOT NULL DEFAULT '',
  cart_total NUMERIC(10,2) NOT NULL DEFAULT 0.00,
  item_count INT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_checkout_feedback_created ON public.checkout_feedback (created_at DESC);

ALTER TABLE public.checkout_feedback ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS admin_manage_checkout_feedback ON public.checkout_feedback;
CREATE POLICY admin_manage_checkout_feedback ON public.checkout_feedback
  FOR ALL
  USING (public.is_admin_user())
  WITH CHECK (public.is_admin_user());
