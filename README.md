# Dr Beppy's E-Commerce Platform

AI-ready organic & eco-lifestyle e-commerce platform built with Next.js 15 (App Router), React 19, TypeScript, Tailwind CSS, Razorpay, OpenAI AI Studio, and Supabase PostgreSQL + Auth + Storage.

## Features
- **Customer Storefront:** Dynamic homepage banners, Shop & category collections, product variants & galleries, search/filtering/sorting, persistent DB-backed cart & wishlist, guest & authenticated checkout (Razorpay + COD), order tracking, blog, reviews, contact & wholesale enquiry forms.
- **Admin CMS (`/admin`):** Role-based access control (`owner`, `admin`, `manager`, `content_editor`, `order_staff`), product & category CRUD, inventory adjustments & movement history, order lifecycle management, coupons, blog & static pages CMS, banners, AI Product Image Studio (with human approval gate), consent-first notifications, and audit logs.
- **Security & Data Integrity:** Row Level Security (RLS) across all PostgreSQL tables, least-privilege PostgREST grants, server-side pricing & stock transactions, idempotent order creation, rate limiting, and private/public Supabase Storage bucket separation.

## Local Setup

1. **Install dependencies** (run from the project root containing `package.json`):
   ```bash
   npm install
   ```

2. **Configure environment variables:**
   Copy `.env.example` to `.env.local` and fill in your credentials:
   ```bash
   cp .env.example .env.local
   ```
   Required Supabase & PostgreSQL variables:
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`
   - `SUPABASE_SERVICE_ROLE_KEY` (server-only)
   - `DATABASE_URL`
   - `DB_SSL=verify`
   - `DB_SSL_CA_FILE` (local path to your Supabase CA certificate, e.g. `certs/prod-ca-2021.crt`) or `DB_SSL_CA` (PEM text)
   - `SESSION_SECRET` (32+ random hex chars, mandatory in production)

3. **Apply PostgreSQL migrations & seed initial data:**
   ```bash
   npm run db:status
   npm run db:migrate
   npm run db:seed
   ```
   To also upload bundled storefront assets into Supabase Storage buckets:
   ```bash
   npm run db:seed -- --upload-assets
   ```

4. **Start development server:**
   ```bash
   npm run dev
   ```
   Open http://localhost:3000 (Admin login: http://localhost:3000/admin/login).

## Verification & Quality Scripts
```bash
npm run lint          # ESLint check
npx tsc --noEmit      # TypeScript check
npm test              # Vitest unit & security matrix tests
npm run scan:secrets  # Verify no secrets or runtime data files are exposed
npm run build         # Production Next.js build
```

Database integration tests (`*.db.test.ts`) require a **disposable** test PostgreSQL database (never point `TEST_DATABASE_URL` at production):
```bash
TEST_DATABASE_URL="<disposable-postgres-url>" npm test
```

## Vercel Deployment Notes
- Set the **Root Directory** in Vercel to the folder containing `package.json`.
- Never configure local filesystem paths (`DB_SSL_CA_FILE`) on Vercel; set `DB_SSL=verify` and `DB_SSL_CA` with the PEM text of `prod-ca-2021.crt` (newlines escaped as `\n`).
- Set `SESSION_SECRET` (32+ chars), `NEXT_PUBLIC_SITE_URL`, `NEXT_PUBLIC_APP_URL`, Razorpay, SMTP, `OPENAI_API_KEY`, and `CRON_SECRET` in Vercel Environment Variables before deploying.
- Run `npm run db:migrate` against your Supabase database prior to promoting a new build.
# e-com
