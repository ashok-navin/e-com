-- Migration 014: close the RLS gap left when 008_hero_slides met the Supabase RLS migrations.
-- hero_slides and schema_migrations were the only public tables without Row Level Security.
-- On Supabase, new public tables are reachable through the REST API by the anon/authenticated
-- roles by default, so without RLS anyone holding the public anon key could read or change them.
-- The application reads/writes these tables through its own server-side connection (table owner),
-- which is not affected by RLS; no policies are added, so the API roles get no access.

ALTER TABLE public.hero_slides ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.schema_migrations ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon')
     AND EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    REVOKE ALL ON public.hero_slides, public.schema_migrations FROM anon, authenticated;
  END IF;
END $$;
