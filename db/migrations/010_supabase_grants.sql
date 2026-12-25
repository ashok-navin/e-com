-- Migration 010: Least-privilege PostgreSQL schema & table GRANTs for Supabase PostgREST roles (anon, authenticated).
-- RLS policies from migrations 008 and 009 filter rows; these GRANTs ensure anon/authenticated can
-- access only intended public-read and customer-scoped tables while sensitive tables stay locked down.

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon')
     AND EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN

    GRANT USAGE ON SCHEMA public TO anon, authenticated;
    GRANT EXECUTE ON FUNCTION public.is_admin_user() TO anon, authenticated;
    GRANT EXECUTE ON FUNCTION public.current_customer_id() TO anon, authenticated;

    -- Public storefront read-only tables (RLS restricts rows to published/approved content)
    GRANT SELECT ON
      public.categories,
      public.products,
      public.product_variants,
      public.product_images,
      public.product_combos,
      public.blogs,
      public.blog_categories,
      public.banners,
      public.site_images,
      public.static_pages,
      public.navigation_settings,
      public.everyday_needs,
      public.everyday_needs_settings,
      public.spotlight_product,
      public.shipping_settings,
      public.reviews
    TO anon, authenticated;

    -- Authenticated customer-owned tables (RLS restricts rows to current_customer_id() / auth.uid())
    GRANT SELECT, INSERT, UPDATE, DELETE ON
      public.profiles,
      public.customer_addresses,
      public.carts,
      public.cart_items,
      public.wishlists,
      public.wishlist_items,
      public.notification_preference,
      public.push_subscription
    TO authenticated;

    GRANT SELECT, UPDATE ON public.customers TO authenticated;

    GRANT SELECT ON
      public.orders,
      public.order_items,
      public.order_status_history,
      public.payments,
      public.communication_consent
    TO authenticated;

    -- Explicitly keep sensitive internal/secret tables inaccessible to anon
    REVOKE ALL ON
      public.admin_users,
      public.admin_credentials,
      public.admin_audit_log,
      public.user_roles,
      public.store_settings,
      public.pending_checkouts,
      public.password_resets,
      public.notification_settings,
      public.checkout_feedback,
      public.rate_limit_hits
    FROM anon;
  END IF;
END $$;
