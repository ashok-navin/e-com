-- Migration 006: AI Product Image Studio hardening (Phase 4).
-- Jobs record who asked, the prompt version and full prompt, real cost from token usage, and timing.
-- The runtime CREATE TABLE in ai-studio-store.ts is removed; this file is the only schema source.

CREATE TABLE IF NOT EXISTS ai_image_jobs (
  id VARCHAR(50) PRIMARY KEY,
  product_id VARCHAR(50) DEFAULT NULL,
  product_name VARCHAR(255) DEFAULT NULL,
  original_image_url TEXT NOT NULL,
  prompt TEXT NOT NULL,
  style_preset VARCHAR(100) DEFAULT NULL,
  generated_image_url TEXT DEFAULT NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'pending',
  openai_model VARCHAR(50) DEFAULT NULL,
  openai_request_id VARCHAR(100) DEFAULT NULL,
  estimated_cost_usd NUMERIC(10,4) DEFAULT NULL,
  error_message TEXT DEFAULT NULL,
  approved_at TIMESTAMP WITH TIME ZONE DEFAULT NULL,
  approved_by VARCHAR(100) DEFAULT NULL,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

ALTER TABLE ai_image_jobs ADD COLUMN IF NOT EXISTS cost_usd NUMERIC(10,4) DEFAULT NULL;
ALTER TABLE ai_image_jobs ADD COLUMN IF NOT EXISTS usage JSONB DEFAULT NULL;
ALTER TABLE ai_image_jobs ADD COLUMN IF NOT EXISTS prompt_version VARCHAR(40) DEFAULT NULL;
ALTER TABLE ai_image_jobs ADD COLUMN IF NOT EXISTS final_prompt TEXT DEFAULT NULL;
ALTER TABLE ai_image_jobs ADD COLUMN IF NOT EXISTS output_size VARCHAR(10) DEFAULT NULL;
ALTER TABLE ai_image_jobs ADD COLUMN IF NOT EXISTS requested_by VARCHAR(255) DEFAULT NULL;
ALTER TABLE ai_image_jobs ADD COLUMN IF NOT EXISTS rejected_at TIMESTAMP WITH TIME ZONE DEFAULT NULL;
ALTER TABLE ai_image_jobs ADD COLUMN IF NOT EXISTS rejected_by VARCHAR(255) DEFAULT NULL;
ALTER TABLE ai_image_jobs ADD COLUMN IF NOT EXISTS started_at TIMESTAMP WITH TIME ZONE DEFAULT NULL;
ALTER TABLE ai_image_jobs ADD COLUMN IF NOT EXISTS finished_at TIMESTAMP WITH TIME ZONE DEFAULT NULL;
ALTER TABLE ai_image_jobs ALTER COLUMN approved_by TYPE VARCHAR(255);

-- The old hard-coded $0.04 "estimate" was never a real figure; keep the column for history but don't count it.
CREATE INDEX IF NOT EXISTS idx_ai_jobs_product ON ai_image_jobs(product_id);
CREATE INDEX IF NOT EXISTS idx_ai_jobs_status ON ai_image_jobs(status);
CREATE INDEX IF NOT EXISTS idx_ai_jobs_created ON ai_image_jobs(created_at);

-- Single-row settings for the studio. No budget is set by default: generation stays off until an
-- Owner/Admin enters one (the amount is the client's decision).
CREATE TABLE IF NOT EXISTS ai_studio_settings (
  id INT PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  monthly_budget_usd NUMERIC(10,2) DEFAULT NULL CHECK (monthly_budget_usd IS NULL OR monthly_budget_usd >= 0),
  updated_by VARCHAR(255) DEFAULT NULL,
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);
INSERT INTO ai_studio_settings (id) VALUES (1) ON CONFLICT (id) DO NOTHING;
