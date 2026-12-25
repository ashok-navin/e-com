-- Migration 008: admin-managed home hero slides (cinematic auto-advancing slider).
-- Image width/height are stored so the storefront never upscales and admin can warn about low resolution.
CREATE TABLE IF NOT EXISTS hero_slides (
  id SERIAL PRIMARY KEY,
  desktop_image TEXT NOT NULL,
  desktop_width INT NOT NULL,
  desktop_height INT NOT NULL,
  mobile_image TEXT DEFAULT NULL,
  mobile_width INT DEFAULT NULL,
  mobile_height INT DEFAULT NULL,
  alt_text VARCHAR(200) NOT NULL DEFAULT '',
  eyebrow VARCHAR(60) DEFAULT NULL,
  heading VARCHAR(90) DEFAULT NULL,
  subtitle VARCHAR(180) DEFAULT NULL,
  cta_label VARCHAR(40) DEFAULT NULL,
  cta_href VARCHAR(300) DEFAULT NULL,
  focal_x SMALLINT NOT NULL DEFAULT 50 CHECK (focal_x BETWEEN 0 AND 100),
  focal_y SMALLINT NOT NULL DEFAULT 50 CHECK (focal_y BETWEEN 0 AND 100),
  text_theme VARCHAR(10) NOT NULL DEFAULT 'light' CHECK (text_theme IN ('light', 'dark')),
  text_position VARCHAR(10) NOT NULL DEFAULT 'left' CHECK (text_position IN ('left', 'center', 'right')),
  sort_order INT NOT NULL DEFAULT 0,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  starts_at TIMESTAMPTZ DEFAULT NULL,
  ends_at TIMESTAMPTZ DEFAULT NULL,
  updated_by VARCHAR(255) DEFAULT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_hero_slides_order ON hero_slides (is_active, sort_order, id);
