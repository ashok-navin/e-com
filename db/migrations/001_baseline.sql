-- Migration 001: baseline schema + first-install seed data for Dr Beppy's.
-- Safe on an existing database: every table uses IF NOT EXISTS and every seed row uses
-- ON CONFLICT DO NOTHING, so live data edited in Admin is never overwritten.
-- =====================================================================
-- DR BEPPY'S - COMPLETE POSTGRESQL DATABASE SCHEMA & INITIAL SEED DATA
-- Target: PostgreSQL 12+ / 13+ / 14+ / 15+ / 16+ & Supabase PostgreSQL
-- Encoding: UTF8
-- =====================================================================


-- =====================================================================
-- MODULE 1: ADMIN USERS & CREDENTIALS
-- =====================================================================
CREATE TABLE IF NOT EXISTS admin_users (
  id SERIAL PRIMARY KEY,
  name VARCHAR(100) NOT NULL DEFAULT 'Admin',
  email VARCHAR(191) NOT NULL UNIQUE,
  password VARCHAR(255) NOT NULL,
  role VARCHAR(50) NOT NULL DEFAULT 'super_admin',
  status VARCHAR(20) NOT NULL DEFAULT 'Active',
  created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- No admin account is seeded. On first start the app creates one with a random temporary
-- password printed once in the server log (see src/lib/admin-auth-store.ts). Change it immediately.

CREATE TABLE IF NOT EXISTS admin_credentials (
  id SERIAL PRIMARY KEY,
  email VARCHAR(255) NOT NULL UNIQUE,
  password VARCHAR(255) NOT NULL,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);


-- =====================================================================
-- MODULE 2: CATEGORIES (With Parent-Child Hierarchy & SEO)
-- =====================================================================
CREATE TABLE IF NOT EXISTS categories (
  id VARCHAR(50) PRIMARY KEY,
  slug VARCHAR(100) NOT NULL UNIQUE,
  name VARCHAR(150) NOT NULL,
  image VARCHAR(255) DEFAULT NULL,
  banner_image VARCHAR(255) DEFAULT NULL,
  description TEXT DEFAULT NULL,
  item_count INT NOT NULL DEFAULT 0,
  status VARCHAR(20) NOT NULL DEFAULT 'Published',
  parent_id VARCHAR(50) DEFAULT NULL,
  collection_label VARCHAR(150) DEFAULT NULL,
  display_order INT NOT NULL DEFAULT 0,
  menu_visible BOOLEAN NOT NULL DEFAULT TRUE,
  seo_title VARCHAR(255) DEFAULT NULL,
  seo_description TEXT DEFAULT NULL,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_categories_parent ON categories(parent_id);
CREATE INDEX IF NOT EXISTS idx_categories_order ON categories(display_order);

INSERT INTO categories (id, slug, name, image, banner_image, description, item_count, status, parent_id, collection_label, display_order, menu_visible, seo_title, seo_description) VALUES
('cat-db-1', 'daily-essentials', 'Daily Essentials', '/images/drbeepys/cat-daily-essentials.jpg', '/images/drbeepys/cat-daily-essentials.jpg', 'Everyday eco-friendly personal care essentials crafted from pure neem wood and sustainable bamboo.', 5, 'Published', NULL, 'DAILY ECO ESSENTIALS', 1, TRUE, 'Daily Essentials | Dr Beppy''s', 'Explore daily eco essentials including pure neem wood combs, scalp massagers, and bamboo hair combs.'),
('cat-db-1-sub-1', 'daily-eco-essentials', 'DAILY ECO ESSENTIALS', '/images/drbeepys/cat-daily-essentials.jpg', '/images/drbeepys/cat-daily-essentials.jpg', 'Handpicked neem wood and bamboo combs under Daily Essentials.', 5, 'Published', 'cat-db-1', 'DAILY ECO ESSENTIALS', 2, TRUE, 'Daily Eco Essentials | Dr Beppy''s', 'Pure neem wood and bamboo hair care essentials.'),
('cat-db-2', '8-herbs-thailam', '8 Herbs Thailam', '/images/drbeepys/cat-8-herbs-thailam.jpg', '/images/drbeepys/cat-8-herbs-thailam.jpg', 'Traditional herbal oil formulations. Catalogue updates managed via Admin CMS.', 0, 'Published', NULL, NULL, 3, TRUE, '8 Herbs Thailam | Dr Beppy''s', '8 Herbs Thailam herbal formulations from Dr Beppy''s.'),
('cat-db-3', 'oudh-perfumes', 'Oudh & Perfumes', '/images/drbeepys/cat-oudh-perfumes.jpg', '/images/drbeepys/cat-oudh-perfumes.jpg', 'Oudh and natural fragrance collection. Catalogue updates managed via Admin CMS.', 0, 'Published', NULL, NULL, 4, TRUE, 'Oudh & Perfumes | Dr Beppy''s', 'Oudh and natural perfumes from Dr Beppy''s.'),
('cat-db-4', 'wooden-crafts', 'Wooden Crafts', '/images/drbeepys/cat-wooden-crafts.jpg', '/images/drbeepys/cat-wooden-crafts.jpg', 'Handcrafted wooden craft pieces and utility items.', 0, 'Published', NULL, NULL, 5, TRUE, 'Wooden Crafts | Dr Beppy''s', 'Handcrafted wooden crafts from Dr Beppy''s.'),
('cat-db-5', 'divine-needs', 'Divine Needs', '/images/drbeepys/cat-divine-needs.jpg', '/images/drbeepys/cat-divine-needs.jpg', 'Sacred and devotional home ritual essentials.', 0, 'Published', NULL, NULL, 6, TRUE, 'Divine Needs | Dr Beppy''s', 'Divine needs and ritual products from Dr Beppy''s.'),
('cat-db-6', 'home-incense-needs', 'Home Incense Needs', '/images/drbeepys/cat-home-incense.jpg', '/images/drbeepys/cat-home-incense.jpg', 'Natural home incense and aromatic essentials.', 0, 'Published', NULL, NULL, 7, TRUE, 'Home Incense Needs | Dr Beppy''s', 'Home incense needs from Dr Beppy''s.'),
('cat-db-7', 'bamboo-crafts', 'Bamboo Crafts', '/images/drbeepys/cat-bamboo-crafts.jpg', '/images/drbeepys/cat-bamboo-crafts.jpg', 'Sustainable handcrafted bamboo lifestyle crafts.', 0, 'Published', NULL, NULL, 8, TRUE, 'Bamboo Crafts | Dr Beppy''s', 'Sustainable bamboo crafts from Dr Beppy''s.')
ON CONFLICT (id) DO NOTHING;

-- =====================================================================
-- MODULE 3: PRODUCTS
-- =====================================================================
CREATE TABLE IF NOT EXISTS products (
  id VARCHAR(50) PRIMARY KEY,
  slug VARCHAR(150) NOT NULL UNIQUE,
  name VARCHAR(255) NOT NULL,
  display_name VARCHAR(255) DEFAULT NULL,
  sku VARCHAR(100) DEFAULT NULL,
  weight VARCHAR(50) DEFAULT NULL,
  price NUMERIC(10,2) NOT NULL DEFAULT 0.00,
  original_price NUMERIC(10,2) DEFAULT NULL,
  mrp NUMERIC(10,2) DEFAULT NULL,
  offer_label VARCHAR(255) DEFAULT NULL,
  offer_badge VARCHAR(100) DEFAULT NULL,
  image VARCHAR(255) DEFAULT NULL,
  category_name VARCHAR(150) DEFAULT NULL,
  category_slug VARCHAR(100) DEFAULT NULL,
  collection_tags JSONB DEFAULT '[]'::jsonb,
  rating NUMERIC(3,1) NOT NULL DEFAULT 0.0,
  review_count INT NOT NULL DEFAULT 0,
  description TEXT DEFAULT NULL,
  in_stock BOOLEAN NOT NULL DEFAULT TRUE,
  stock INT NOT NULL DEFAULT 50,
  low_stock_threshold INT NOT NULL DEFAULT 5,
  organic_cert VARCHAR(150) DEFAULT NULL,
  badge VARCHAR(50) DEFAULT NULL,
  hsn_code VARCHAR(50) DEFAULT NULL,
  is_featured BOOLEAN NOT NULL DEFAULT FALSE,
  benefits JSONB DEFAULT NULL,
  nutrition JSONB DEFAULT NULL,
  variants JSONB DEFAULT NULL,
  images JSONB DEFAULT '[]'::jsonb,
  meta_title VARCHAR(255) DEFAULT NULL,
  meta_description TEXT DEFAULT NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'Published',
  sales_count_mode VARCHAR(20) DEFAULT 'website',
  manual_sales_count INT DEFAULT 0,
  wholesale_eligible BOOLEAN NOT NULL DEFAULT FALSE,
  wholesale_price NUMERIC(10,2) DEFAULT NULL,
  min_order_qty INT NOT NULL DEFAULT 1,
  usage_duration_days INT DEFAULT NULL,
  resale_reminder_days_before INT NOT NULL DEFAULT 5,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_products_category ON products(category_slug);
CREATE INDEX IF NOT EXISTS idx_products_status ON products(status);
CREATE INDEX IF NOT EXISTS idx_products_featured ON products(is_featured);

INSERT INTO products (
  id, slug, name, display_name, weight, price, original_price, mrp, offer_label, offer_badge,
  image, category_name, category_slug, collection_tags, rating, review_count, description,
  in_stock, stock, badge, is_featured, benefits, variants, images, meta_title, meta_description, status
) VALUES
(
  'db-prod-1',
  'dual-tooth-comb',
  'Dual Tooth Comb',
  'NEEM WOOD COMB',
  'Standard',
  99,
  NULL,
  NULL,
  '60% INTRODUCTORY OFFER @ just Rs 99',
  '60% INTRODUCTORY OFFER',
  '/images/drbeepys/prod-dual-tooth-comb.jpg',
  'Daily Essentials',
  'daily-essentials',
  '["daily-eco-essentials"]'::jsonb,
  0.0,
  0,
  'Made of Pure Neem wood. Preferred for both detangling and normal comb use.',
  TRUE,
  50,
  'Introductory Offer',
  TRUE,
  '["Made of Pure Neem wood","Preferred for both detangling and normal comb use"]'::jsonb,
  '[{"size":"Standard","price":99}]'::jsonb,
  '["/images/drbeepys/prod-dual-tooth-comb.jpg"]'::jsonb,
  'NEEM WOOD COMB (Dual Tooth Comb) | Dr Beppy''s',
  'Made of Pure Neem wood; preferred for both detangling and normal comb use.',
  'Published'
),
(
  'db-prod-2',
  'detangle-comb',
  'Detangle Comb',
  'DETANGLE COMB',
  'Standard',
  99,
  NULL,
  NULL,
  '60% INTRODUCTORY OFFER @ just Rs 99',
  '60% INTRODUCTORY OFFER',
  '/images/drbeepys/prod-detangle-comb.jpg',
  'Daily Essentials',
  'daily-essentials',
  '["daily-eco-essentials"]'::jsonb,
  0.0,
  0,
  'Made of Pure Neem wood. Preferred for detangling and curly hair.',
  TRUE,
  50,
  'Introductory Offer',
  TRUE,
  '["Made of Pure Neem wood","Preferred for detangling and curly hair"]'::jsonb,
  '[{"size":"Standard","price":99}]'::jsonb,
  '["/images/drbeepys/prod-detangle-comb.jpg"]'::jsonb,
  'Detangle Comb (Pure Neem Wood) | Dr Beppy''s',
  'Made of Pure Neem wood; preferred for detangling and curly hair.',
  'Published'
),
(
  'db-prod-3',
  'pin-tail-comb',
  'Pin Tail Comb',
  'PIN TAIL COMB',
  'Standard',
  99,
  NULL,
  NULL,
  '60% INTRODUCTORY OFFER @ just Rs 99',
  '60% INTRODUCTORY OFFER',
  '/images/drbeepys/prod-pin-tail-comb.jpg',
  'Daily Essentials',
  'daily-essentials',
  '["daily-eco-essentials"]'::jsonb,
  0.0,
  0,
  'Made of Pure Neem wood. Preferred for centering the hair as well as hair styling.',
  TRUE,
  50,
  'Introductory Offer',
  TRUE,
  '["Made of Pure Neem wood","Preferred for centering the hair as well as hair styling"]'::jsonb,
  '[{"size":"Standard","price":99}]'::jsonb,
  '["/images/drbeepys/prod-pin-tail-comb.jpg"]'::jsonb,
  'Pin Tail Comb (Pure Neem Wood) | Dr Beppy''s',
  'Made of Pure Neem wood; preferred for centering the hair as well as hair styling.',
  'Published'
),
(
  'db-prod-4',
  'wooden-scalp-massager',
  'Wooden Scalp Massager',
  'WOODEN SCALP MASSAGER',
  'Standard',
  180,
  NULL,
  NULL,
  '50% INTRODUCTORY OFFER @ just Rs 180',
  '50% INTRODUCTORY OFFER',
  '/images/drbeepys/prod-scalp-massager.jpg',
  'Daily Essentials',
  'daily-essentials',
  '["daily-eco-essentials"]'::jsonb,
  0.0,
  0,
  'Made of Pure Neem wood. Used for scalp and dandruff care through regular massage and for smooth head massage.',
  TRUE,
  50,
  'Introductory Offer',
  TRUE,
  '["Made of Pure Neem wood","Used for smooth head massage","Supplied for regular scalp care routine"]'::jsonb,
  '[{"size":"Standard","price":180}]'::jsonb,
  '["/images/drbeepys/prod-scalp-massager.jpg"]'::jsonb,
  'Wooden Scalp Massager (Pure Neem Wood) | Dr Beppy''s',
  'Made of Pure Neem wood for smooth head massage.',
  'Published'
),
(
  'db-prod-5',
  'bamboo-hair-comb',
  'Bamboo Hair Comb',
  'BAMBOO HAIR COMB',
  'Standard',
  380,
  NULL,
  NULL,
  '60% INTRODUCTORY OFFER @ just Rs 380',
  '60% INTRODUCTORY OFFER',
  '/images/drbeepys/prod-bamboo-comb.jpg',
  'Daily Essentials',
  'daily-essentials',
  '["daily-eco-essentials"]'::jsonb,
  0.0,
  0,
  'Made of exquisite Bamboo. Ideal for deep combing and use with coconut oil.',
  TRUE,
  50,
  'Signature',
  TRUE,
  '["Made of exquisite Bamboo","For deep combing","Suitable for use with coconut oil"]'::jsonb,
  '[{"size":"Standard","price":380}]'::jsonb,
  '["/images/drbeepys/prod-bamboo-comb.jpg"]'::jsonb,
  'Bamboo Hair Comb | Dr Beppy''s',
  'Made of exquisite Bamboo; designed for deep combing and use with coconut oil.',
  'Published'
)
ON CONFLICT (id) DO NOTHING;

-- =====================================================================
-- MODULE 4: CUSTOMERS, ORDERS, COUPONS, REVIEWS, MESSAGES
-- =====================================================================
CREATE TABLE IF NOT EXISTS customers (
  id VARCHAR(50) PRIMARY KEY,
  name VARCHAR(150) NOT NULL,
  email VARCHAR(191) NOT NULL UNIQUE,
  phone VARCHAR(30) DEFAULT NULL,
  password VARCHAR(255) DEFAULT NULL,
  address TEXT DEFAULT NULL,
  orders_count INT NOT NULL DEFAULT 0,
  total_spent NUMERIC(10,2) NOT NULL DEFAULT 0.00,
  status VARCHAR(50) NOT NULL DEFAULT 'New',
  joined_date VARCHAR(50) DEFAULT NULL,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS orders (
  id VARCHAR(50) PRIMARY KEY,
  customer_name VARCHAR(150) NOT NULL,
  customer_email VARCHAR(191) DEFAULT NULL,
  customer_phone VARCHAR(30) DEFAULT NULL,
  shipping_address TEXT NOT NULL,
  subtotal NUMERIC(10,2) NOT NULL DEFAULT 0.00,
  delivery_charge NUMERIC(10,2) NOT NULL DEFAULT 0.00,
  discount NUMERIC(10,2) NOT NULL DEFAULT 0.00,
  total_amount NUMERIC(10,2) NOT NULL DEFAULT 0.00,
  payment_method VARCHAR(50) NOT NULL DEFAULT 'Cash on Delivery',
  payment_status VARCHAR(50) NOT NULL DEFAULT 'Pending',
  order_status VARCHAR(50) NOT NULL DEFAULT 'Processing',
  notes TEXT DEFAULT NULL,
  order_date VARCHAR(50) DEFAULT NULL,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS order_items (
  id SERIAL PRIMARY KEY,
  order_id VARCHAR(50) NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  product_id VARCHAR(50) DEFAULT NULL,
  product_name VARCHAR(255) NOT NULL,
  weight VARCHAR(50) DEFAULT NULL,
  price NUMERIC(10,2) NOT NULL DEFAULT 0.00,
  quantity INT NOT NULL DEFAULT 1,
  image VARCHAR(255) DEFAULT NULL
);

CREATE TABLE IF NOT EXISTS coupons (
  id VARCHAR(50) PRIMARY KEY,
  code VARCHAR(50) NOT NULL UNIQUE,
  description VARCHAR(255) DEFAULT NULL,
  discount_type VARCHAR(20) NOT NULL DEFAULT 'fixed',
  discount_value NUMERIC(10,2) NOT NULL DEFAULT 0.00,
  min_order_value NUMERIC(10,2) NOT NULL DEFAULT 0.00,
  status VARCHAR(20) NOT NULL DEFAULT 'Active',
  created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS contact_messages (
  id VARCHAR(50) PRIMARY KEY,
  name VARCHAR(150) NOT NULL,
  email VARCHAR(191) NOT NULL,
  phone VARCHAR(30) DEFAULT NULL,
  topic VARCHAR(150) DEFAULT NULL,
  message TEXT NOT NULL,
  date_formatted VARCHAR(50) DEFAULT NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'Unread',
  created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS reviews (
  id VARCHAR(50) PRIMARY KEY,
  product_id VARCHAR(50) DEFAULT NULL,
  product_name VARCHAR(255) NOT NULL,
  name VARCHAR(150) NOT NULL,
  rating INT NOT NULL DEFAULT 5,
  comment TEXT NOT NULL,
  is_verified BOOLEAN NOT NULL DEFAULT FALSE,
  status VARCHAR(20) NOT NULL DEFAULT 'pending',
  date_formatted VARCHAR(50) DEFAULT 'Just now',
  created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- =====================================================================
-- MODULE 5: CURATED MODULES, SPOTLIGHT, COMBOS, SUBSCRIBERS, SETTINGS
-- =====================================================================
CREATE TABLE IF NOT EXISTS everyday_needs (
  id VARCHAR(50) PRIMARY KEY,
  title VARCHAR(150) NOT NULL,
  subtitle VARCHAR(255) DEFAULT NULL,
  image VARCHAR(255) NOT NULL,
  icon_name VARCHAR(50) DEFAULT 'leaf',
  href VARCHAR(255) NOT NULL,
  sort_order INT NOT NULL DEFAULT 0,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

INSERT INTO everyday_needs (id, title, subtitle, image, icon_name, href, sort_order) VALUES
('need_1', 'Daily Eco Essentials', 'Pure neem wood & bamboo hair care', '/images/drbeepys/cat-daily-essentials.jpg', 'leaf', '/category/daily-essentials', 1),
('need_2', 'Oudh & Perfumes', 'Artisanal natural fragrances', '/images/drbeepys/cat-oudh-perfumes.jpg', 'sparkles', '/category/oudh-perfumes', 2),
('need_3', '8 Herbs Thailam', 'Traditional herbal care', '/images/drbeepys/cat-8-herbs-thailam.jpg', 'droplet', '/category/8-herbs-thailam', 3),
('need_4', 'Divine & Incense', 'Sacred home rituals & aromatics', '/images/drbeepys/cat-home-incense.jpg', 'flame', '/category/home-incense-needs', 4),
('need_5', 'Wooden & Bamboo Crafts', 'Sustainable handcrafted living', '/images/drbeepys/cat-bamboo-crafts.jpg', 'home', '/category/bamboo-crafts', 5)
ON CONFLICT (id) DO NOTHING;

CREATE TABLE IF NOT EXISTS everyday_needs_settings (
  id INT PRIMARY KEY DEFAULT 1,
  section_heading VARCHAR(255) NOT NULL DEFAULT 'Explore Dr Beppy''s Collections',
  section_subtitle TEXT NOT NULL DEFAULT 'Crafted essentials across hair care, herbal wellness, fragrances, and sacred living.',
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

INSERT INTO everyday_needs_settings (id, section_heading, section_subtitle)
VALUES (1, 'Explore Dr Beppy''s Collections', 'Crafted essentials across hair care, herbal wellness, fragrances, and sacred living.')
ON CONFLICT (id) DO NOTHING;

CREATE TABLE IF NOT EXISTS spotlight_product (
  id INT PRIMARY KEY DEFAULT 1,
  enabled BOOLEAN NOT NULL DEFAULT TRUE,
  badge VARCHAR(100) DEFAULT 'SIGNATURE CRAFTSMANSHIP',
  title VARCHAR(255) NOT NULL,
  description TEXT NOT NULL,
  image VARCHAR(255) NOT NULL,
  rating NUMERIC(3,1) NOT NULL DEFAULT 0.0,
  review_count INT NOT NULL DEFAULT 0,
  features_json JSONB DEFAULT NULL,
  variants_json JSONB DEFAULT NULL,
  trust_badges_json JSONB DEFAULT NULL,
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

INSERT INTO spotlight_product (id, enabled, badge, title, description, image, rating, review_count, features_json, variants_json, trust_badges_json) VALUES
(1, TRUE, 'SIGNATURE CRAFTSMANSHIP', 'Bamboo Hair Comb', 'Made of exquisite Bamboo. Crafted for deep combing and ideal for use with coconut oil.', '/images/drbeepys/prod-bamboo-comb.jpg', 0.0, 0, '[{"title":"Exquisite Bamboo","icon":"leaf"},{"title":"Deep Combing","icon":"sparkles"},{"title":"Coconut Oil Friendly","icon":"drop"}]'::jsonb, '[{"size":"Standard (60% Intro Offer)","price":380,"isPopular":true}]'::jsonb, '{"securePackagingText":"Careful Packaging","freshDeliveryText":"Pan-India Dispatch"}'::jsonb)
ON CONFLICT (id) DO NOTHING;

CREATE TABLE IF NOT EXISTS product_combos (
  id VARCHAR(100) PRIMARY KEY,
  title VARCHAR(255) NOT NULL,
  slug VARCHAR(150) NOT NULL,
  badge VARCHAR(100),
  description TEXT,
  included_items TEXT,
  price NUMERIC(10,2) NOT NULL DEFAULT 0,
  mrp NUMERIC(10,2) NOT NULL DEFAULT 0,
  image VARCHAR(255),
  images JSONB DEFAULT '[]'::jsonb,
  in_stock BOOLEAN NOT NULL DEFAULT TRUE,
  status VARCHAR(20) NOT NULL DEFAULT 'Published',
  featured BOOLEAN NOT NULL DEFAULT FALSE,
  stock INTEGER DEFAULT 50,
  hsn_code VARCHAR(50),
  benefits JSONB DEFAULT '[]'::jsonb,
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS subscribers (
  id VARCHAR(50) PRIMARY KEY,
  email VARCHAR(191) NOT NULL UNIQUE,
  source VARCHAR(50) NOT NULL DEFAULT 'footer',
  status VARCHAR(20) NOT NULL DEFAULT 'Active',
  subscribed_at VARCHAR(50) DEFAULT NULL,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS email_campaigns (
  id VARCHAR(50) PRIMARY KEY,
  subject VARCHAR(255) NOT NULL,
  campaign_type VARCHAR(50) NOT NULL DEFAULT 'coupon',
  headline VARCHAR(255) DEFAULT NULL,
  coupon_code VARCHAR(50) DEFAULT NULL,
  discount_value VARCHAR(50) DEFAULT NULL,
  message TEXT NOT NULL,
  recipient_count INT NOT NULL DEFAULT 0,
  recipients_json JSONB DEFAULT NULL,
  status VARCHAR(50) NOT NULL DEFAULT 'Sent',
  sent_at VARCHAR(50) DEFAULT NULL,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS store_settings (
  id INT PRIMARY KEY DEFAULT 1,
  store_name VARCHAR(150) NOT NULL DEFAULT 'Dr Beppy''s',
  store_email VARCHAR(191) NOT NULL DEFAULT '',
  store_phone VARCHAR(50) DEFAULT '',
  store_address TEXT DEFAULT NULL,
  shop_timings VARCHAR(255) DEFAULT NULL,
  smtp_host VARCHAR(100) DEFAULT 'smtp.gmail.com',
  smtp_port INT DEFAULT 465,
  smtp_user VARCHAR(191) DEFAULT NULL,
  smtp_pass VARCHAR(255) DEFAULT NULL,
  sender_name VARCHAR(100) DEFAULT 'Dr Beppy''s',
  tier1_max_amount INT DEFAULT 499,
  tier1_delivery_fee INT DEFAULT 40,
  tier2_max_amount INT DEFAULT 998,
  tier2_delivery_fee INT DEFAULT 25,
  free_shipping_min_amount INT DEFAULT 999,
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS shipping_settings (
  id INT PRIMARY KEY DEFAULT 1,
  tier1_max_amount INT DEFAULT 499,
  tier1_delivery_fee INT DEFAULT 40,
  tier2_max_amount INT DEFAULT 998,
  tier2_delivery_fee INT DEFAULT 25,
  free_shipping_min_amount INT DEFAULT 999,
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

INSERT INTO store_settings (id, store_name, store_email, store_phone, store_address, shop_timings, sender_name)
VALUES (1, 'Dr Beppy''s', '', '', '', '', 'Dr Beppy''s')
ON CONFLICT (id) DO NOTHING;

INSERT INTO shipping_settings (id) VALUES (1) ON CONFLICT (id) DO NOTHING;

CREATE TABLE IF NOT EXISTS site_images (
  image_key VARCHAR(100) PRIMARY KEY,
  url TEXT NOT NULL,
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- =====================================================================
-- MODULE 6: BLOG & MARKETING CMS
-- =====================================================================
CREATE TABLE IF NOT EXISTS blog_categories (
  id VARCHAR(50) PRIMARY KEY,
  slug VARCHAR(100) NOT NULL UNIQUE,
  name VARCHAR(150) NOT NULL,
  sort_order INT NOT NULL DEFAULT 0,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

INSERT INTO blog_categories (id, slug, name, sort_order) VALUES
('bcat-1', 'eco-care', 'Daily Eco Care', 1),
('bcat-2', 'craftsmanship', 'Neem & Bamboo Craft', 2),
('bcat-3', 'botanical-living', 'Botanical Living', 3),
('bcat-4', 'brand-journal', 'Brand Journal', 4)
ON CONFLICT (id) DO NOTHING;

CREATE TABLE IF NOT EXISTS blogs (
  id VARCHAR(50) PRIMARY KEY,
  slug VARCHAR(200) NOT NULL UNIQUE,
  title VARCHAR(255) NOT NULL,
  excerpt TEXT DEFAULT NULL,
  content TEXT DEFAULT NULL,
  featured_image VARCHAR(255) DEFAULT NULL,
  author VARCHAR(100) NOT NULL DEFAULT 'Dr Beppy''s Editorial',
  status VARCHAR(20) NOT NULL DEFAULT 'draft',
  published_at TIMESTAMP WITH TIME ZONE DEFAULT NULL,
  category_id VARCHAR(50) DEFAULT NULL,
  category_name VARCHAR(150) DEFAULT NULL,
  tags JSONB DEFAULT '[]'::jsonb,
  related_product_ids JSONB DEFAULT '[]'::jsonb,
  meta_title VARCHAR(255) DEFAULT NULL,
  meta_description TEXT DEFAULT NULL,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_blogs_status ON blogs(status);
CREATE INDEX IF NOT EXISTS idx_blogs_slug ON blogs(slug);

-- =====================================================================
-- MODULE 7: EDITABLE STATIC PAGES, WHOLESALE ENQUIRIES & NAVIGATION
-- =====================================================================
CREATE TABLE IF NOT EXISTS static_pages (
  id VARCHAR(50) PRIMARY KEY,
  slug VARCHAR(100) NOT NULL UNIQUE,
  title VARCHAR(255) NOT NULL,
  content TEXT NOT NULL DEFAULT '',
  faqs JSONB DEFAULT '[]'::jsonb,
  meta_title VARCHAR(255) DEFAULT NULL,
  meta_description TEXT DEFAULT NULL,
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS wholesale_enquiries (
  id VARCHAR(50) PRIMARY KEY,
  name VARCHAR(150) NOT NULL,
  email VARCHAR(191) NOT NULL,
  phone VARCHAR(30) DEFAULT NULL,
  company VARCHAR(150) DEFAULT NULL,
  country VARCHAR(100) DEFAULT NULL,
  products_interested TEXT DEFAULT NULL,
  quantity_range VARCHAR(100) DEFAULT NULL,
  message TEXT DEFAULT NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'New',
  created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS navigation_settings (
  id VARCHAR(50) PRIMARY KEY,
  label VARCHAR(100) NOT NULL,
  href VARCHAR(255) NOT NULL,
  has_dropdown BOOLEAN NOT NULL DEFAULT FALSE,
  dropdown_type VARCHAR(30) DEFAULT NULL,
  is_visible BOOLEAN NOT NULL DEFAULT TRUE,
  sort_order INT NOT NULL DEFAULT 0
);

INSERT INTO navigation_settings (id, label, href, has_dropdown, dropdown_type, is_visible, sort_order) VALUES
('nav-1', 'Home', '/', FALSE, NULL, TRUE, 1),
('nav-2', 'Shop', '/shop', TRUE, 'megamenu', TRUE, 2),
('nav-3', 'Marketing', '/blog', TRUE, 'blog', TRUE, 3),
('nav-4', 'About Us', '/about', FALSE, NULL, TRUE, 4),
('nav-5', 'Wholesale', '/wholesale', FALSE, NULL, TRUE, 5),
('nav-6', 'Contact', '/contact', FALSE, NULL, TRUE, 6)
ON CONFLICT (id) DO NOTHING;

-- =====================================================================
-- MODULE 8: AI PRODUCT IMAGE STUDIO (OpenAI + Admin Approval Gate)
-- =====================================================================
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

CREATE INDEX IF NOT EXISTS idx_ai_jobs_product ON ai_image_jobs(product_id);
CREATE INDEX IF NOT EXISTS idx_ai_jobs_status ON ai_image_jobs(status);

-- =====================================================================
-- MODULE 9: NOTIFICATIONS, WHATSAPP REMINDERS, BROWSER PUSH & RESALE CYCLES
-- =====================================================================
CREATE TABLE IF NOT EXISTS notification_settings (
  id INT PRIMARY KEY DEFAULT 1,
  settings_json JSONB NOT NULL,
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS non_purchased_events (
  id VARCHAR(80) PRIMARY KEY,
  customer_id VARCHAR(80) DEFAULT NULL,
  customer_name VARCHAR(150) NOT NULL,
  customer_phone VARCHAR(30) NOT NULL,
  customer_email VARCHAR(191) DEFAULT NULL,
  product_id VARCHAR(80) NOT NULL,
  product_name VARCHAR(255) NOT NULL,
  product_slug VARCHAR(150) NOT NULL,
  product_image TEXT DEFAULT NULL,
  product_price NUMERIC(10,2) NOT NULL DEFAULT 0,
  viewed_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
  reminder_scheduled_at TIMESTAMP WITH TIME ZONE NOT NULL,
  reminder_sent_at TIMESTAMP WITH TIME ZONE DEFAULT NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'pending',
  last_error TEXT DEFAULT NULL
);

CREATE TABLE IF NOT EXISTS cart_abandonment_tracking (
  id VARCHAR(80) PRIMARY KEY,
  customer_id VARCHAR(80) DEFAULT NULL,
  customer_name VARCHAR(150) NOT NULL,
  customer_phone VARCHAR(30) NOT NULL,
  customer_email VARCHAR(191) DEFAULT NULL,
  items_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  subtotal NUMERIC(10,2) NOT NULL DEFAULT 0,
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
  reminder_scheduled_at TIMESTAMP WITH TIME ZONE NOT NULL,
  reminder_sent_at TIMESTAMP WITH TIME ZONE DEFAULT NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'active',
  last_error TEXT DEFAULT NULL
);

CREATE TABLE IF NOT EXISTS push_subscriptions (
  id VARCHAR(80) PRIMARY KEY,
  customer_id VARCHAR(80) DEFAULT NULL,
  customer_name VARCHAR(150) NOT NULL,
  customer_email VARCHAR(191) DEFAULT NULL,
  customer_phone VARCHAR(30) DEFAULT NULL,
  endpoint TEXT NOT NULL UNIQUE,
  keys_json JSONB DEFAULT NULL,
  permission VARCHAR(20) NOT NULL DEFAULT 'default',
  user_agent TEXT DEFAULT NULL,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
  last_notified_at TIMESTAMP WITH TIME ZONE DEFAULT NULL
);

CREATE TABLE IF NOT EXISTS browser_push_campaigns (
  id VARCHAR(80) PRIMARY KEY,
  title VARCHAR(255) NOT NULL,
  body TEXT NOT NULL,
  target_url TEXT NOT NULL DEFAULT '/',
  audience VARCHAR(40) NOT NULL DEFAULT 'all_subscribed',
  sent_count INT NOT NULL DEFAULT 0,
  delivered_to_customer_ids JSONB DEFAULT '[]'::jsonb,
  mode VARCHAR(30) NOT NULL DEFAULT 'live_browser',
  created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS product_usage_cycles (
  id VARCHAR(80) PRIMARY KEY,
  order_id VARCHAR(80) NOT NULL,
  customer_id VARCHAR(80) DEFAULT NULL,
  customer_name VARCHAR(150) NOT NULL,
  customer_phone VARCHAR(30) NOT NULL,
  customer_email VARCHAR(191) DEFAULT NULL,
  product_id VARCHAR(80) NOT NULL,
  product_name VARCHAR(255) NOT NULL,
  product_slug VARCHAR(150) NOT NULL,
  product_image TEXT DEFAULT NULL,
  purchase_date TIMESTAMP WITH TIME ZONE NOT NULL,
  usage_duration_days INT NOT NULL,
  remind_days_before INT NOT NULL DEFAULT 5,
  due_date TIMESTAMP WITH TIME ZONE NOT NULL,
  reminder_date TIMESTAMP WITH TIME ZONE NOT NULL,
  reminder_sent_at TIMESTAMP WITH TIME ZONE DEFAULT NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'scheduled',
  last_error TEXT DEFAULT NULL
);

CREATE TABLE IF NOT EXISTS notification_logs (
  id VARCHAR(80) PRIMARY KEY,
  channel VARCHAR(30) NOT NULL,
  category VARCHAR(30) NOT NULL,
  recipient_name VARCHAR(150) NOT NULL,
  recipient_contact VARCHAR(191) NOT NULL,
  product_name VARCHAR(255) DEFAULT NULL,
  message_preview TEXT NOT NULL,
  status VARCHAR(30) NOT NULL,
  mode VARCHAR(20) NOT NULL DEFAULT 'provision',
  wa_deep_link TEXT DEFAULT NULL,
  error_message TEXT DEFAULT NULL,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

