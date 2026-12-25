# Dr Beppy's — AGENTS.md

## Project Overview
Dr Beppy's is an AI-ready organic & eco-lifestyle e-commerce platform built on Next.js 15 (App Router) and TypeScript, transformed from the Ilai Organics foundation.

## Technology Stack (Actual Installed)
- **Frontend & API**: Next.js 15.5 (App Router, Server Components, Route Handlers), React 19, TypeScript 5.9
- **Styling & Design System**: Tailwind CSS 3.4 + CSS variables in `src/app/globals.css` + tokens in `src/lib/brand-tokens.ts`
- **Database**: PostgreSQL via `pg` (`src/lib/db.ts`), Supabase-compatible via `DATABASE_URL` or `DB_*` env vars. When a database is configured it is the ONLY data store (errors are raised, JSON files are never written — `src/lib/data-mode.ts`). Without a database, `src/data/*.json` is used for local development. Schema = versioned SQL migrations in `db/migrations/` applied with `npm run db:migrate`.
- **Payments & Email**: Razorpay (`razorpay`), Nodemailer (`nodemailer`)
- **AI Studio**: Official `openai` SDK + `sharp` (`src/lib/ai-service.ts`, `src/lib/ai-studio-store.ts`) — server-side only, rate-limited, mandatory admin approval gate.
- **Testing / quality**: Vitest (`npm test`), ESLint 9 flat config (`npm run lint`)

## Catalogue & Product Rules
- **7 Active Categories**: Daily Essentials (with child collection `DAILY ECO ESSENTIALS`), 8 Herbs Thailam, Oudh & Perfumes, Wooden Crafts, Divine Needs, Home Incense Needs, Bamboo Crafts.
- **Display Name Override**: `Product.displayName` overrides storefront display title while preserving internal SKU/product name (`Dual Tooth Comb` displays as `NEEM WOOD COMB`).
- **Pricing Integrity**: Never fabricate MRPs or crossed-out reference prices. Display `offerLabel` / `offerBadge` and only render crossed-out `mrp` when explicitly confirmed by admin (`mrp > price`).
- **Reviews & Claims**: Never fabricate reviews or unapproved health/medical claims.

## Key Routes
- Customer Storefront: `/`, `/shop`, `/category/[slug]`, `/product/[slug]`, `/cart`, `/checkout`, `/login`, `/account`, `/wishlist`, `/about`, `/contact`, `/blog`, `/blog/[slug]`, `/faq`, `/wholesale`, `/terms`, `/privacy`, `/shipping`
- Admin CMS (`/admin/*`, guarded by `src/middleware.ts`): `/admin/dashboard`, `/admin/categories`, `/admin/products`, `/admin/ai-studio`, `/admin/blog`, `/admin/pages`, `/admin/wholesale`, `/admin/banners`, `/admin/spotlight`, `/admin/orders`, `/admin/reviews`, `/admin/customers`, `/admin/subscribers`, `/admin/messages`, `/admin/settings`

## AI Studio Rules
1. `OPENAI_API_KEY` must remain server-side only (never `NEXT_PUBLIC_`).
2. Original product images are preserved in `/public/uploads/ai-originals/`.
3. Generated visuals are stored in `/public/uploads/ai-generated/` with status `generated` and **never auto-published** until admin calls `/api/admin/ai-studio/approve`.
4. When `OPENAI_API_KEY` is unset, AI Studio operates cleanly in **Provision Mode**.

## Development Commands
```bash
npm install
npm run dev      # Start local dev server
npm test         # Run Vitest unit & integration tests
npm run lint     # Run ESLint
npm run build    # Production Next.js build
npm run db:status   # List applied / pending SQL migrations
npm run db:migrate  # Apply pending migrations (uses DATABASE_URL or DB_* env vars)
npm run zip      # cPanel deploy archive (excludes src/data runtime data and secrets)
```

## Production Requirements
- `SESSION_SECRET` (32+ chars) is mandatory when `NODE_ENV=production`; the app refuses to sign sessions without it.
- Run `npm run db:migrate` before starting a new build against the database.
- Scheduled reminders: call `/api/cron/notifications` with header `Authorization: Bearer $CRON_SECRET`.
- Automated WhatsApp reminders are held (not sent) until customer consent records exist (Phase 5).

