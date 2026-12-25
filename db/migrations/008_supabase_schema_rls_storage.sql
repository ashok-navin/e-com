-- Migration 008: Fresh Supabase PostgreSQL architecture, normalized relational tables,
-- Row Level Security (RLS) policies, and Supabase Storage buckets/policies.
-- Safe on an empty Supabase PostgreSQL project (after 001-007) AND on standalone PostgreSQL test DBs.

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- Shared updated_at trigger helper
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$;

-- =====================================================================
-- 1. AUTH LINKAGE, PROFILES & USER ROLES
-- =====================================================================
ALTER TABLE customers ADD COLUMN IF NOT EXISTS auth_user_id UUID;
CREATE UNIQUE INDEX IF NOT EXISTS customers_auth_user_uidx
  ON customers (auth_user_id) WHERE auth_user_id IS NOT NULL;

ALTER TABLE admin_users ADD COLUMN IF NOT EXISTS auth_user_id UUID;
CREATE UNIQUE INDEX IF NOT EXISTS admin_users_auth_user_uidx
  ON admin_users (auth_user_id) WHERE auth_user_id IS NOT NULL;

ALTER TABLE categories ADD COLUMN IF NOT EXISTS archived_at TIMESTAMPTZ;
ALTER TABLE blogs ADD COLUMN IF NOT EXISTS archived_at TIMESTAMPTZ;

CREATE TABLE IF NOT EXISTS profiles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  auth_user_id UUID UNIQUE,
  customer_id VARCHAR(50) UNIQUE REFERENCES customers(id) ON DELETE SET NULL,
  full_name VARCHAR(150) NOT NULL DEFAULT '',
  email VARCHAR(191) NOT NULL UNIQUE,
  phone VARCHAR(30),
  avatar_url TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_profiles_customer_id ON profiles (customer_id);

CREATE TABLE IF NOT EXISTS user_roles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  auth_user_id UUID,
  email VARCHAR(191) NOT NULL,
  role VARCHAR(50) NOT NULL DEFAULT 'customer',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (email, role)
);
CREATE INDEX IF NOT EXISTS idx_user_roles_auth_user ON user_roles (auth_user_id);
CREATE INDEX IF NOT EXISTS idx_user_roles_email ON user_roles (LOWER(email));

-- Link auth.users foreign keys when running inside Supabase
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_namespace WHERE nspname = 'auth')
     AND EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'auth' AND table_name = 'users') THEN
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'profiles_auth_user_id_fkey') THEN
      ALTER TABLE profiles
        ADD CONSTRAINT profiles_auth_user_id_fkey
        FOREIGN KEY (auth_user_id) REFERENCES auth.users(id) ON DELETE SET NULL;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'user_roles_auth_user_id_fkey') THEN
      ALTER TABLE user_roles
        ADD CONSTRAINT user_roles_auth_user_id_fkey
        FOREIGN KEY (auth_user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
    END IF;
  END IF;
END $$;

-- =====================================================================
-- 2. NORMALIZED CATALOG, VARIANTS, IMAGES & INVENTORY
-- =====================================================================
CREATE TABLE IF NOT EXISTS product_variants (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id VARCHAR(50) NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  label VARCHAR(100) NOT NULL,
  sku VARCHAR(100),
  price NUMERIC(10,2) NOT NULL DEFAULT 0.00,
  mrp NUMERIC(10,2),
  stock INT NOT NULL DEFAULT 0,
  is_default BOOLEAN NOT NULL DEFAULT FALSE,
  sort_order INT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (product_id, label)
);
CREATE INDEX IF NOT EXISTS idx_product_variants_product ON product_variants (product_id, sort_order);

CREATE TABLE IF NOT EXISTS product_images (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id VARCHAR(50) NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  url TEXT NOT NULL,
  storage_bucket VARCHAR(64),
  storage_path TEXT,
  alt_text VARCHAR(255),
  is_primary BOOLEAN NOT NULL DEFAULT FALSE,
  is_ai_generated BOOLEAN NOT NULL DEFAULT FALSE,
  sort_order INT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (product_id, url)
);
CREATE INDEX IF NOT EXISTS idx_product_images_product ON product_images (product_id, sort_order);

CREATE TABLE IF NOT EXISTS inventory (
  item_kind VARCHAR(20) NOT NULL CHECK (item_kind IN ('product', 'combo')),
  item_id VARCHAR(100) NOT NULL,
  stock INT NOT NULL DEFAULT 0,
  reserved_stock INT NOT NULL DEFAULT 0,
  low_stock_threshold INT NOT NULL DEFAULT 5,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (item_kind, item_id)
);

-- =====================================================================
-- 3. PERSISTENT CARTS & WISHLISTS
-- =====================================================================
CREATE TABLE IF NOT EXISTS carts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  customer_id VARCHAR(50) REFERENCES customers(id) ON DELETE CASCADE,
  guest_token VARCHAR(120) UNIQUE,
  status VARCHAR(20) NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'converted', 'abandoned')),
  coupon_code VARCHAR(50),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE UNIQUE INDEX IF NOT EXISTS carts_active_customer_uidx
  ON carts (customer_id) WHERE customer_id IS NOT NULL AND status = 'active';
CREATE INDEX IF NOT EXISTS idx_carts_guest_token ON carts (guest_token);

CREATE TABLE IF NOT EXISTS cart_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  cart_id UUID NOT NULL REFERENCES carts(id) ON DELETE CASCADE,
  product_id VARCHAR(50) NOT NULL,
  item_kind VARCHAR(20) NOT NULL DEFAULT 'product' CHECK (item_kind IN ('product', 'combo')),
  variant_label VARCHAR(100) NOT NULL DEFAULT '',
  quantity INT NOT NULL CHECK (quantity > 0),
  unit_price NUMERIC(10,2) NOT NULL DEFAULT 0.00,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (cart_id, product_id, item_kind, variant_label)
);
CREATE INDEX IF NOT EXISTS idx_cart_items_cart ON cart_items (cart_id);

CREATE TABLE IF NOT EXISTS wishlists (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  customer_id VARCHAR(50) REFERENCES customers(id) ON DELETE CASCADE,
  guest_token VARCHAR(120) UNIQUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE UNIQUE INDEX IF NOT EXISTS wishlists_customer_uidx
  ON wishlists (customer_id) WHERE customer_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_wishlists_guest_token ON wishlists (guest_token);

CREATE TABLE IF NOT EXISTS wishlist_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  wishlist_id UUID NOT NULL REFERENCES wishlists(id) ON DELETE CASCADE,
  product_id VARCHAR(50) NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (wishlist_id, product_id)
);
CREATE INDEX IF NOT EXISTS idx_wishlist_items_wishlist ON wishlist_items (wishlist_id);

-- =====================================================================
-- 4. NORMALIZED PAYMENTS & BANNERS
-- =====================================================================
CREATE TABLE IF NOT EXISTS payments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id VARCHAR(50) NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  provider VARCHAR(30) NOT NULL DEFAULT 'razorpay',
  razorpay_order_id VARCHAR(64),
  razorpay_payment_id VARCHAR(64) UNIQUE,
  amount NUMERIC(10,2) NOT NULL DEFAULT 0.00,
  currency VARCHAR(10) NOT NULL DEFAULT 'INR',
  method VARCHAR(50),
  status VARCHAR(30) NOT NULL DEFAULT 'pending',
  raw_payload JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_payments_order ON payments (order_id);
CREATE INDEX IF NOT EXISTS idx_payments_rp_order ON payments (razorpay_order_id);

CREATE TABLE IF NOT EXISTS banners (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  banner_key VARCHAR(100) NOT NULL UNIQUE,
  page VARCHAR(50) NOT NULL DEFAULT 'home',
  title VARCHAR(255),
  image_url TEXT NOT NULL,
  storage_bucket VARCHAR(64),
  storage_path TEXT,
  is_published BOOLEAN NOT NULL DEFAULT TRUE,
  sort_order INT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Attach updated_at triggers
DO $$
DECLARE
  t TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'profiles', 'user_roles', 'product_variants', 'inventory',
    'carts', 'cart_items', 'wishlists', 'payments', 'banners'
  ]
  LOOP
    EXECUTE format('DROP TRIGGER IF EXISTS trg_%I_updated_at ON %I', t, t);
    EXECUTE format(
      'CREATE TRIGGER trg_%I_updated_at BEFORE UPDATE ON %I FOR EACH ROW EXECUTE FUNCTION public.set_updated_at()',
      t, t
    );
  END LOOP;
END $$;

-- =====================================================================
-- 5. IDEMPOTENT BACKFILL FROM EXISTING TABLES
-- =====================================================================
INSERT INTO user_roles (auth_user_id, email, role)
SELECT auth_user_id, LOWER(email), role
FROM admin_users
WHERE status = 'Active'
ON CONFLICT (email, role) DO NOTHING;

INSERT INTO profiles (auth_user_id, customer_id, full_name, email, phone)
SELECT auth_user_id, id, name, LOWER(email), phone
FROM customers
ON CONFLICT (email) DO NOTHING;

INSERT INTO inventory (item_kind, item_id, stock, low_stock_threshold)
SELECT 'product', id, COALESCE(stock, 0), COALESCE(low_stock_threshold, 5)
FROM products
ON CONFLICT (item_kind, item_id) DO NOTHING;

INSERT INTO inventory (item_kind, item_id, stock, low_stock_threshold)
SELECT 'combo', id, COALESCE(stock, 0), 5
FROM product_combos
ON CONFLICT (item_kind, item_id) DO NOTHING;

INSERT INTO product_variants (product_id, label, sku, price, mrp, stock, is_default, sort_order)
SELECT
  p.id,
  COALESCE(NULLIF(v.elem->>'size', ''), COALESCE(NULLIF(p.weight, ''), 'Standard')),
  p.sku,
  COALESCE((v.elem->>'price')::numeric, p.price, 0),
  COALESCE((v.elem->>'mrp')::numeric, p.mrp),
  COALESCE(p.stock, 0),
  (v.ord = 1),
  v.ord::int
FROM products p
CROSS JOIN LATERAL jsonb_array_elements(
  CASE WHEN jsonb_typeof(p.variants) = 'array' AND jsonb_array_length(p.variants) > 0
       THEN p.variants
       ELSE jsonb_build_array(jsonb_build_object('size', COALESCE(NULLIF(p.weight, ''), 'Standard'), 'price', p.price))
  END
) WITH ORDINALITY AS v(elem, ord)
ON CONFLICT (product_id, label) DO NOTHING;

INSERT INTO product_images (product_id, url, is_primary, is_ai_generated, sort_order)
SELECT
  p.id,
  img.val,
  (img.ord = 1),
  (img.val LIKE '%/ai-generated/%'),
  img.ord::int
FROM products p
CROSS JOIN LATERAL jsonb_array_elements_text(
  CASE WHEN jsonb_typeof(p.images) = 'array' AND jsonb_array_length(p.images) > 0
       THEN p.images
       WHEN p.image IS NOT NULL AND p.image <> '' THEN jsonb_build_array(p.image)
       ELSE '[]'::jsonb
  END
) WITH ORDINALITY AS img(val, ord)
WHERE img.val <> ''
ON CONFLICT (product_id, url) DO NOTHING;

INSERT INTO banners (banner_key, page, title, image_url, is_published)
SELECT
  image_key,
  split_part(image_key, '_', 1),
  image_key,
  url,
  TRUE
FROM site_images
ON CONFLICT (banner_key) DO NOTHING;

-- =====================================================================
-- 6. ROW LEVEL SECURITY (RLS) HELPERS & POLICIES
-- =====================================================================
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_namespace WHERE nspname = 'auth') THEN
    CREATE OR REPLACE FUNCTION public.is_admin_user()
    RETURNS BOOLEAN
    LANGUAGE sql
    STABLE
    SECURITY DEFINER
    SET search_path = public, auth
    AS $fn$
      SELECT EXISTS (
        SELECT 1
        FROM public.admin_users au
        WHERE au.status = 'Active'
          AND (
            au.auth_user_id = (SELECT auth.uid())
            OR LOWER(au.email) = LOWER(COALESCE((SELECT auth.jwt() ->> 'email'), ''))
          )
      )
      OR EXISTS (
        SELECT 1
        FROM public.user_roles ur
        WHERE ur.role IN ('owner', 'admin', 'manager', 'editor', 'viewer')
          AND (
            ur.auth_user_id = (SELECT auth.uid())
            OR LOWER(ur.email) = LOWER(COALESCE((SELECT auth.jwt() ->> 'email'), ''))
          )
      );
    $fn$;

    CREATE OR REPLACE FUNCTION public.current_customer_id()
    RETURNS VARCHAR
    LANGUAGE sql
    STABLE
    SECURITY DEFINER
    SET search_path = public, auth
    AS $fn$
      SELECT COALESCE(
        (SELECT c.id FROM public.customers c WHERE c.auth_user_id = (SELECT auth.uid()) LIMIT 1),
        (SELECT p.customer_id FROM public.profiles p WHERE p.auth_user_id = (SELECT auth.uid()) LIMIT 1)
      );
    $fn$;
  ELSE
    -- Fallback stubs for standalone PostgreSQL test environments without Supabase auth schema
    CREATE OR REPLACE FUNCTION public.is_admin_user()
    RETURNS BOOLEAN
    LANGUAGE sql
    STABLE
    AS $fn$ SELECT FALSE; $fn$;

    CREATE OR REPLACE FUNCTION public.current_customer_id()
    RETURNS VARCHAR
    LANGUAGE sql
    STABLE
    AS $fn$ SELECT NULL::VARCHAR; $fn$;
  END IF;
END $$;

-- Enable RLS across all application tables
DO $$
DECLARE
  tbl TEXT;
BEGIN
  FOREACH tbl IN ARRAY ARRAY[
    'admin_users', 'admin_credentials', 'admin_audit_log',
    'profiles', 'user_roles',
    'categories', 'products', 'product_variants', 'product_images', 'product_combos',
    'inventory', 'inventory_movements',
    'customers', 'customer_addresses', 'carts', 'cart_items', 'wishlists', 'wishlist_items',
    'orders', 'order_items', 'order_status_history', 'payments', 'pending_checkouts', 'password_resets',
    'coupons', 'coupon_redemptions', 'blogs', 'blog_categories', 'banners', 'site_images',
    'static_pages', 'navigation_settings', 'everyday_needs', 'everyday_needs_settings',
    'spotlight_product', 'store_settings', 'shipping_settings',
    'reviews', 'contact_messages', 'wholesale_enquiries', 'subscribers', 'email_campaigns',
    'ai_image_jobs', 'ai_studio_settings', 'rate_limit_hits',
    'communication_consent', 'notification_preference', 'product_interest_event',
    'cart_abandonment_event', 'notification_schedule', 'notification_attempt',
    'push_subscription', 'notification_engine_config', 'notification_logs',
    'non_purchased_events', 'cart_abandonment_tracking', 'push_subscriptions',
    'browser_push_campaigns', 'product_usage_cycles'
  ]
  LOOP
    IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = tbl) THEN
      EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', tbl);
    END IF;
  END LOOP;
END $$;

-- Public storefront read policies (published content only)
DROP POLICY IF EXISTS public_read_published_categories ON categories;
CREATE POLICY public_read_published_categories ON categories
  FOR SELECT USING (status = 'Published' AND archived_at IS NULL);

DROP POLICY IF EXISTS public_read_published_products ON products;
CREATE POLICY public_read_published_products ON products
  FOR SELECT USING (status = 'Published' AND archived_at IS NULL);

DROP POLICY IF EXISTS public_read_published_product_variants ON product_variants;
CREATE POLICY public_read_published_product_variants ON product_variants
  FOR SELECT USING (
    EXISTS (SELECT 1 FROM products p WHERE p.id = product_id AND p.status = 'Published' AND p.archived_at IS NULL)
  );

DROP POLICY IF EXISTS public_read_published_product_images ON product_images;
CREATE POLICY public_read_published_product_images ON product_images
  FOR SELECT USING (
    EXISTS (SELECT 1 FROM products p WHERE p.id = product_id AND p.status = 'Published' AND p.archived_at IS NULL)
  );

DROP POLICY IF EXISTS public_read_published_combos ON product_combos;
CREATE POLICY public_read_published_combos ON product_combos
  FOR SELECT USING (status = 'Published');

DROP POLICY IF EXISTS public_read_published_blogs ON blogs;
CREATE POLICY public_read_published_blogs ON blogs
  FOR SELECT USING (LOWER(status) = 'published' AND archived_at IS NULL);

DROP POLICY IF EXISTS public_read_blog_categories ON blog_categories;
CREATE POLICY public_read_blog_categories ON blog_categories
  FOR SELECT USING (TRUE);

DROP POLICY IF EXISTS public_read_published_banners ON banners;
CREATE POLICY public_read_published_banners ON banners
  FOR SELECT USING (is_published = TRUE);

DROP POLICY IF EXISTS public_read_site_images ON site_images;
CREATE POLICY public_read_site_images ON site_images
  FOR SELECT USING (TRUE);

DROP POLICY IF EXISTS public_read_static_pages ON static_pages;
CREATE POLICY public_read_static_pages ON static_pages
  FOR SELECT USING (TRUE);

DROP POLICY IF EXISTS public_read_navigation ON navigation_settings;
CREATE POLICY public_read_navigation ON navigation_settings
  FOR SELECT USING (is_visible = TRUE);

DROP POLICY IF EXISTS public_read_everyday_needs ON everyday_needs;
CREATE POLICY public_read_everyday_needs ON everyday_needs
  FOR SELECT USING (TRUE);

DROP POLICY IF EXISTS public_read_everyday_needs_settings ON everyday_needs_settings;
CREATE POLICY public_read_everyday_needs_settings ON everyday_needs_settings
  FOR SELECT USING (TRUE);

DROP POLICY IF EXISTS public_read_spotlight ON spotlight_product;
CREATE POLICY public_read_spotlight ON spotlight_product
  FOR SELECT USING (enabled = TRUE);

DROP POLICY IF EXISTS public_read_shipping_settings ON shipping_settings;
CREATE POLICY public_read_shipping_settings ON shipping_settings
  FOR SELECT USING (TRUE);

DROP POLICY IF EXISTS public_read_approved_reviews ON reviews;
CREATE POLICY public_read_approved_reviews ON reviews
  FOR SELECT USING (LOWER(status) = 'approved');

-- Customer-isolated policies (authenticated customer owns only their records)
DROP POLICY IF EXISTS customer_own_profile ON profiles;
CREATE POLICY customer_own_profile ON profiles
  FOR ALL
  USING (
    (EXISTS (SELECT 1 FROM pg_namespace WHERE nspname = 'auth') AND auth_user_id IS NOT NULL AND auth_user_id = (SELECT auth.uid()))
    OR customer_id = public.current_customer_id()
  )
  WITH CHECK (
    (EXISTS (SELECT 1 FROM pg_namespace WHERE nspname = 'auth') AND auth_user_id IS NOT NULL AND auth_user_id = (SELECT auth.uid()))
    OR customer_id = public.current_customer_id()
  );

DROP POLICY IF EXISTS customer_own_record ON customers;
CREATE POLICY customer_own_record ON customers
  FOR SELECT USING (id = public.current_customer_id());

DROP POLICY IF EXISTS customer_update_own_record ON customers;
CREATE POLICY customer_update_own_record ON customers
  FOR UPDATE
  USING (id = public.current_customer_id())
  WITH CHECK (id = public.current_customer_id());

DROP POLICY IF EXISTS customer_own_addresses ON customer_addresses;
CREATE POLICY customer_own_addresses ON customer_addresses
  FOR ALL
  USING (customer_id = public.current_customer_id())
  WITH CHECK (customer_id = public.current_customer_id());

DROP POLICY IF EXISTS customer_own_carts ON carts;
CREATE POLICY customer_own_carts ON carts
  FOR ALL
  USING (customer_id = public.current_customer_id())
  WITH CHECK (customer_id = public.current_customer_id());

DROP POLICY IF EXISTS customer_own_cart_items ON cart_items;
CREATE POLICY customer_own_cart_items ON cart_items
  FOR ALL
  USING (EXISTS (SELECT 1 FROM carts c WHERE c.id = cart_id AND c.customer_id = public.current_customer_id()))
  WITH CHECK (EXISTS (SELECT 1 FROM carts c WHERE c.id = cart_id AND c.customer_id = public.current_customer_id()));

DROP POLICY IF EXISTS customer_own_wishlists ON wishlists;
CREATE POLICY customer_own_wishlists ON wishlists
  FOR ALL
  USING (customer_id = public.current_customer_id())
  WITH CHECK (customer_id = public.current_customer_id());

DROP POLICY IF EXISTS customer_own_wishlist_items ON wishlist_items;
CREATE POLICY customer_own_wishlist_items ON wishlist_items
  FOR ALL
  USING (EXISTS (SELECT 1 FROM wishlists w WHERE w.id = wishlist_id AND w.customer_id = public.current_customer_id()))
  WITH CHECK (EXISTS (SELECT 1 FROM wishlists w WHERE w.id = wishlist_id AND w.customer_id = public.current_customer_id()));

DROP POLICY IF EXISTS customer_own_orders ON orders;
CREATE POLICY customer_own_orders ON orders
  FOR SELECT USING (customer_id = public.current_customer_id());

DROP POLICY IF EXISTS customer_own_order_items ON order_items;
CREATE POLICY customer_own_order_items ON order_items
  FOR SELECT USING (
    EXISTS (SELECT 1 FROM orders o WHERE o.id = order_id AND o.customer_id = public.current_customer_id())
  );

DROP POLICY IF EXISTS customer_own_order_history ON order_status_history;
CREATE POLICY customer_own_order_history ON order_status_history
  FOR SELECT USING (
    customer_visible = TRUE
    AND EXISTS (SELECT 1 FROM orders o WHERE o.id = order_id AND o.customer_id = public.current_customer_id())
  );

DROP POLICY IF EXISTS customer_own_payments ON payments;
CREATE POLICY customer_own_payments ON payments
  FOR SELECT USING (
    EXISTS (SELECT 1 FROM orders o WHERE o.id = order_id AND o.customer_id = public.current_customer_id())
  );

DROP POLICY IF EXISTS customer_own_consent ON communication_consent;
CREATE POLICY customer_own_consent ON communication_consent
  FOR SELECT USING (customer_id = public.current_customer_id());

DROP POLICY IF EXISTS customer_own_notif_prefs ON notification_preference;
CREATE POLICY customer_own_notif_prefs ON notification_preference
  FOR ALL
  USING (customer_id = public.current_customer_id())
  WITH CHECK (customer_id = public.current_customer_id());

DROP POLICY IF EXISTS customer_own_push_subs ON push_subscription;
CREATE POLICY customer_own_push_subs ON push_subscription
  FOR ALL
  USING (customer_id = public.current_customer_id())
  WITH CHECK (customer_id = public.current_customer_id());

-- Admin management policies across business tables
DO $$
DECLARE
  admin_tbl TEXT;
BEGIN
  FOREACH admin_tbl IN ARRAY ARRAY[
    'categories', 'products', 'product_variants', 'product_images', 'product_combos',
    'inventory', 'inventory_movements',
    'customers', 'customer_addresses', 'profiles',
    'orders', 'order_items', 'order_status_history', 'payments',
    'coupons', 'coupon_redemptions',
    'blogs', 'blog_categories', 'banners', 'site_images', 'static_pages', 'navigation_settings',
    'everyday_needs', 'everyday_needs_settings', 'spotlight_product',
    'store_settings', 'shipping_settings',
    'reviews', 'contact_messages', 'wholesale_enquiries', 'subscribers', 'email_campaigns',
    'ai_image_jobs', 'ai_studio_settings', 'admin_audit_log',
    'communication_consent', 'notification_preference', 'notification_schedule',
    'notification_attempt', 'push_subscription', 'notification_engine_config'
  ]
  LOOP
    EXECUTE format('DROP POLICY IF EXISTS admin_manage_%I ON public.%I', admin_tbl, admin_tbl);
    EXECUTE format(
      'CREATE POLICY admin_manage_%I ON public.%I FOR ALL USING (public.is_admin_user()) WITH CHECK (public.is_admin_user())',
      admin_tbl, admin_tbl
    );
  END LOOP;
END $$;

-- =====================================================================
-- 7. SUPABASE STORAGE BUCKETS & ACCESS POLICIES
-- =====================================================================
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_namespace WHERE nspname = 'storage')
     AND EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'storage' AND table_name = 'buckets') THEN

    -- Public storefront media buckets (public read, admin write)
    INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
    VALUES
      ('product-images', 'product-images', TRUE, 8388608, ARRAY['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/avif']),
      ('product-gallery', 'product-gallery', TRUE, 8388608, ARRAY['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/avif']),
      ('category-images', 'category-images', TRUE, 8388608, ARRAY['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/avif']),
      ('homepage-banners', 'homepage-banners', TRUE, 8388608, ARRAY['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/avif']),
      ('blog-images', 'blog-images', TRUE, 8388608, ARRAY['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/avif']),
      -- Private AI Studio buckets (originals and unapproved drafts never public)
      ('ai-originals', 'ai-originals', FALSE, 8388608, ARRAY['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/avif']),
      ('ai-generated-images', 'ai-generated-images', FALSE, 8388608, ARRAY['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/avif'])
    ON CONFLICT (id) DO UPDATE SET
      public = EXCLUDED.public,
      file_size_limit = EXCLUDED.file_size_limit,
      allowed_mime_types = EXCLUDED.allowed_mime_types;

    -- Storage object RLS policies
    DROP POLICY IF EXISTS storage_public_read_media ON storage.objects;
    CREATE POLICY storage_public_read_media ON storage.objects
      FOR SELECT
      USING (bucket_id IN ('product-images', 'product-gallery', 'category-images', 'homepage-banners', 'blog-images'));

    DROP POLICY IF EXISTS storage_admin_read_ai_private ON storage.objects;
    CREATE POLICY storage_admin_read_ai_private ON storage.objects
      FOR SELECT
      USING (bucket_id IN ('ai-originals', 'ai-generated-images') AND public.is_admin_user());

    DROP POLICY IF EXISTS storage_admin_insert_media ON storage.objects;
    CREATE POLICY storage_admin_insert_media ON storage.objects
      FOR INSERT
      WITH CHECK (
        bucket_id IN (
          'product-images', 'product-gallery', 'category-images',
          'homepage-banners', 'blog-images', 'ai-originals', 'ai-generated-images'
        )
        AND public.is_admin_user()
      );

    DROP POLICY IF EXISTS storage_admin_update_media ON storage.objects;
    CREATE POLICY storage_admin_update_media ON storage.objects
      FOR UPDATE
      USING (
        bucket_id IN (
          'product-images', 'product-gallery', 'category-images',
          'homepage-banners', 'blog-images', 'ai-originals', 'ai-generated-images'
        )
        AND public.is_admin_user()
      )
      WITH CHECK (public.is_admin_user());

    DROP POLICY IF EXISTS storage_admin_delete_media ON storage.objects;
    CREATE POLICY storage_admin_delete_media ON storage.objects
      FOR DELETE
      USING (
        bucket_id IN (
          'product-images', 'product-gallery', 'category-images',
          'homepage-banners', 'blog-images', 'ai-originals', 'ai-generated-images'
        )
        AND public.is_admin_user()
      );
  END IF;
END $$;
