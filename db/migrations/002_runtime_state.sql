-- Migration 002: move runtime state from local JSON files into PostgreSQL.
-- Used by src/lib/pending-checkouts.ts and src/lib/password-resets.ts.

-- Server-priced checkouts waiting for Razorpay payment confirmation (webhook or browser callback).
CREATE TABLE IF NOT EXISTS pending_checkouts (
  razorpay_order_id VARCHAR(64) PRIMARY KEY,
  payload JSONB NOT NULL,
  order_id VARCHAR(64),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS pending_checkouts_created_at_idx ON pending_checkouts (created_at);

-- One-time customer password reset tokens (only a SHA-256 hash of each token is stored).
CREATE TABLE IF NOT EXISTS password_resets (
  token_hash VARCHAR(64) PRIMARY KEY,
  customer_id VARCHAR(64) NOT NULL,
  email VARCHAR(191) NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL
);
CREATE INDEX IF NOT EXISTS password_resets_customer_idx ON password_resets (customer_id);
