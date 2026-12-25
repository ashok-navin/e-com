-- Migration 007: consent-first notification engine (Phase 5).
-- New tables only; the older notification tables (non_purchased_events, cart_abandonment_tracking,
-- push_subscriptions, notification_logs, …) are left untouched for history and are no longer written.

-- Append-only consent log. The current state for (customer, channel, purpose) is the latest row.
CREATE TABLE IF NOT EXISTS communication_consent (
  id BIGSERIAL PRIMARY KEY,
  customer_id VARCHAR(50) NOT NULL,
  channel VARCHAR(20) NOT NULL CHECK (channel IN ('whatsapp', 'browser_push')),
  purpose VARCHAR(30) NOT NULL DEFAULT 'reminders' CHECK (purpose IN ('reminders')),
  status VARCHAR(10) NOT NULL CHECK (status IN ('granted', 'withdrawn')),
  source VARCHAR(30) NOT NULL,            -- account | checkout | browser_prompt | whatsapp_stop | admin
  consent_text_version VARCHAR(40) DEFAULT NULL,
  contact VARCHAR(191) DEFAULT NULL,      -- the phone number the consent was given for (WhatsApp)
  recorded_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_consent_lookup ON communication_consent (customer_id, channel, purpose, recorded_at DESC);

-- Per-customer opt-out of individual reminder types (only meaningful while consent is granted)
CREATE TABLE IF NOT EXISTS notification_preference (
  customer_id VARCHAR(50) NOT NULL,
  category VARCHAR(30) NOT NULL CHECK (category IN ('cart', 'interest', 'repeat')),
  enabled BOOLEAN NOT NULL DEFAULT TRUE,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (customer_id, category)
);

-- Signed-in product views (recorded only while the customer has reminder consent)
CREATE TABLE IF NOT EXISTS product_interest_event (
  id BIGSERIAL PRIMARY KEY,
  customer_id VARCHAR(50) NOT NULL,
  product_id VARCHAR(50) NOT NULL,
  occurred_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_interest_customer ON product_interest_event (customer_id, occurred_at DESC);

-- Latest cart snapshot per signed-in customer; version increases on every change
CREATE TABLE IF NOT EXISTS cart_abandonment_event (
  customer_id VARCHAR(50) PRIMARY KEY,
  items JSONB NOT NULL DEFAULT '[]'::jsonb,
  subtotal NUMERIC(10,2) NOT NULL DEFAULT 0,
  version INT NOT NULL DEFAULT 1,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  cleared_at TIMESTAMPTZ DEFAULT NULL,
  converted_at TIMESTAMPTZ DEFAULT NULL
);

-- One row per planned message. dedup_key makes scheduling idempotent.
CREATE TABLE IF NOT EXISTS notification_schedule (
  id BIGSERIAL PRIMARY KEY,
  customer_id VARCHAR(50) NOT NULL,
  channel VARCHAR(20) NOT NULL CHECK (channel IN ('whatsapp', 'browser_push')),
  category VARCHAR(30) NOT NULL CHECK (category IN ('cart', 'interest', 'repeat', 'campaign')),
  dedup_key VARCHAR(200) NOT NULL UNIQUE,
  payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  due_at TIMESTAMPTZ NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  status VARCHAR(12) NOT NULL DEFAULT 'queued'
    CHECK (status IN ('queued', 'sending', 'accepted', 'failed', 'cancelled', 'expired')),
  status_reason VARCHAR(200) DEFAULT NULL,
  attempts INT NOT NULL DEFAULT 0,
  next_attempt_at TIMESTAMPTZ NOT NULL,
  locked_at TIMESTAMPTZ DEFAULT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  completed_at TIMESTAMPTZ DEFAULT NULL
);
CREATE INDEX IF NOT EXISTS idx_schedule_due ON notification_schedule (status, next_attempt_at);
CREATE INDEX IF NOT EXISTS idx_schedule_customer ON notification_schedule (customer_id, status);

-- Every send attempt, with the provider's answer. "accepted" means the provider took the message,
-- never that it was delivered; delivery_status is filled only from provider callbacks.
CREATE TABLE IF NOT EXISTS notification_attempt (
  id BIGSERIAL PRIMARY KEY,
  schedule_id BIGINT NOT NULL REFERENCES notification_schedule(id) ON DELETE CASCADE,
  attempted_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  outcome VARCHAR(10) NOT NULL CHECK (outcome IN ('accepted', 'failed')),
  provider VARCHAR(20) NOT NULL,
  provider_message_id VARCHAR(200) DEFAULT NULL,
  http_status INT DEFAULT NULL,
  error TEXT DEFAULT NULL,
  delivery_status VARCHAR(12) DEFAULT NULL CHECK (delivery_status IS NULL OR delivery_status IN ('sent', 'delivered', 'read', 'failed')),
  delivery_updated_at TIMESTAMPTZ DEFAULT NULL,
  clicked_at TIMESTAMPTZ DEFAULT NULL
);
CREATE INDEX IF NOT EXISTS idx_attempt_schedule ON notification_attempt (schedule_id);
CREATE INDEX IF NOT EXISTS idx_attempt_provider_msg ON notification_attempt (provider_message_id);
CREATE INDEX IF NOT EXISTS idx_attempt_recent ON notification_attempt (attempted_at DESC);

-- Real Web Push subscriptions only (an https endpoint with keys)
CREATE TABLE IF NOT EXISTS push_subscription (
  id BIGSERIAL PRIMARY KEY,
  customer_id VARCHAR(50) NOT NULL,
  endpoint TEXT NOT NULL UNIQUE,
  p256dh VARCHAR(200) NOT NULL,
  auth VARCHAR(100) NOT NULL,
  user_agent TEXT DEFAULT NULL,
  status VARCHAR(10) NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'expired', 'revoked')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  last_success_at TIMESTAMPTZ DEFAULT NULL,
  last_failure_at TIMESTAMPTZ DEFAULT NULL,
  failure_count INT NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS idx_push_customer ON push_subscription (customer_id, status);

-- Engine settings (single row). Every interval, window and cap starts empty: they are the client's
-- decision, and a category stays off until its required values are set.
CREATE TABLE IF NOT EXISTS notification_engine_config (
  id INT PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  config JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_by VARCHAR(255) DEFAULT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
INSERT INTO notification_engine_config (id) VALUES (1) ON CONFLICT (id) DO NOTHING;
