-- Migration 005: separate "is this note visible to the customer" from "is this status change visible".
-- A status change is always shown on the customer's tracking timeline; an internal note on it is not.
ALTER TABLE order_status_history ADD COLUMN IF NOT EXISTS note_visible BOOLEAN NOT NULL DEFAULT TRUE;
-- Existing internal-only rows: keep their notes internal
UPDATE order_status_history SET note_visible = FALSE WHERE customer_visible = FALSE;
