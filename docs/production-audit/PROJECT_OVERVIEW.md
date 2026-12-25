# DR. BEEPY'S — Project Overview (Phase 0 Audit)

Audit date: 2026-12-01 · Scope: read-only inspection of `dr-beepys-storefront/` · Reference: Project Master Document v1.3

> Method: directory/dependency inspection, targeted code reads, safe checks (`vitest`, `tsc`, `next build`) executed in an **isolated scratch copy** with `npm ci` from the existing lockfile. The original folder was not modified except for the creation of `docs/production-audit/`. The project folder is **not a git repository** (no history, no branch protection).

## 1. Actual technology stack (installed versions from `package-lock.json`)

| Layer | Declared | Installed | Master Doc v1.3 target | Gap |
|---|---|---|---|---|
| Framework | next ^15.1.0 | **15.5.27** (App Router) | Next.js App Router | ✅ match |
| UI runtime | react ^19 | 19.3.0 | React | ✅ |
| Language | typescript ^5.7 | 5.9.3 (`strict` per tsconfig) | TS strict | ✅ |
| Styling | tailwindcss ^3.4 | 3.4.19 | Tailwind | ✅ |
| Components | — | none (hand-rolled + `lucide-react`) | shadcn/ui + Radix | ❌ not present |
| Motion | — | none (CSS + custom hooks) | Motion (Framer) | ❌ not present |
| Data fetching / state | — | `fetch` + React Context + `localStorage` | TanStack Query + Zustand | ❌ not present |
| Forms/validation | — | hand-written (`src/lib/validation.ts`) | RHF + Zod | ❌ not present |
| Backend | — | Next.js Route Handlers (`src/app/api/**`) | NestJS modular monolith | ⚠ deviation (acceptable; doc §19.1 says existing working stack takes precedence) |
| DB access | pg ^8.23 | 8.23.1 raw SQL | Supabase Postgres via Prisma | ⚠ raw `pg`, no ORM, no migrations |
| Payments | razorpay ^2.9 | 2.9.8 | Razorpay | ✅ |
| AI | openai ^4.77 | 4.104.0 + sharp 0.33.5 | OpenAI SDK + Sharp | ✅ |
| Email | nodemailer | 10.1.1 | SMTP | ✅ |
| Jobs | — | none (HTTP cron endpoint) | pg-boss | ❌ |
| Web Push | — | **no `web-push` library** | Web Push + VAPID | ❌ server cannot send push |
| Tests | vitest ^2.1 | 2.1.9 | Vitest + Playwright | ⚠ no Playwright |
| Lint | `next lint` script | **ESLint not installed, no config** | ESLint + Prettier | ❌ `npm run lint` cannot run |

Runtime observed: Node v26.13.0 / npm 11.20.0 on the audit machine. npm 11 blocks `sharp`'s install script by default (warning in `npm ci`), but `require('sharp')` loaded successfully.

## 2. Architecture

```
Browser ──► Next.js (App Router, SSR pages + client components)
              │
              ├─ src/middleware.ts  (admin cookie gate for /admin/* and default-deny /api/*)
              ├─ src/app/api/**     (≈45 route handlers = the "backend")
              └─ src/lib/*-store.ts (data access, 25 stores)
                     │
                     ├─ PostgreSQL via pg Pool (src/lib/db.ts) — only if DB_PASSWORD or DATABASE_URL set
                     └─ JSON files in src/data/*.json — fallback AND, for several modules, the primary store
```

### Dual-mode persistence (critical architectural characteristic)
Every store reads Postgres when configured and **silently falls back** to JSON files in `src/data/` on any error (`queryDb` returns `[]` on failure: `src/lib/db.ts:66-75`). Several modules are **JSON-only even when a DB is configured**:

| Module | Persistence | Evidence |
|---|---|---|
| Pending Razorpay checkouts | JSON only | `src/lib/pending-checkouts.ts:11` |
| Notification events, push subscriptions, logs | JSON primary, DB write-only mirror | `src/lib/notifications-store.ts:23, 86-121` |
| Session secret (when env unset) | file `src/data/session-secret.txt` | `src/lib/session.ts:16-44` |
| Password reset tokens | JSON | `src/lib/password-resets.ts` |
| Uploaded media / AI images | local disk `public/uploads/` | `src/app/api/upload/route.ts`, `src/lib/ai-service.ts:171` |

Consequence: the app requires a **single long-lived process with a writable filesystem** (cPanel/Passenger). It is not safe on serverless, multi-instance, or read-only hosts, and redeploying (zip overwrite) can wipe runtime data.

Schema management: `drbeepys_schema.sql` (static) + **63 runtime `CREATE TABLE IF NOT EXISTS` / `ALTER TABLE` statements** executed inside request paths across `src/lib/*`. There is no migration tool or version table.

### Deployment
- `server.js` custom HTTP server for cPanel/Passenger (`app.js` entry). It recursively chmods `.next` and `public` on every boot and serves `/uploads/*` and `/images/*` directly from disk.
- `npm run zip` packages `.next`, `public`, **`src` (including `src/data/*.json` runtime data and `session-secret.txt`)** into `drbeepys-deploy.zip`.
- `next.config.mjs`: `images.unoptimized: true` and `remotePatterns: hostname '**'` → no image optimization, any remote host allowed.
- No security headers, no CSP.

## 3. Folder structure (abridged)

```
dr-beepys-storefront/
├─ AGENTS.md, CLAUDE.md           project rules (exist, partially accurate)
├─ drbeepys_schema.sql            30 KB static schema + seed
├─ scripts/generate_schema.js     LEGACY Ilai schema generator (writes cpanel_ilai_organics_schema.sql)
├─ server.js / app.js             cPanel production server
├─ public/
│  ├─ brand/temp-logo.jpg         temporary logo
│  ├─ images/                     118 files — majority are Ilai Organics assets (ghee, milk, founder…)
│  ├─ images/drbeepys/            22 Dr Beepy's assets (categories + 5 products)
│  ├─ uploads/                    11 admin uploads (incl. Ilai leaf cursor)
│  └─ sw.js                       service worker
└─ src/
   ├─ app/                        storefront routes, /admin/* (24 pages), /api/* (~45 handlers)
   ├─ components/{admin,checkout,common,home,shop}
   ├─ context/{CartContext,AdminAuthContext}.tsx
   ├─ data/                       21 JSON/TS runtime data files (catalogue seed, credentials hash, orders, customers…)
   ├─ hooks/, types/index.ts
   ├─ lib/                        37 modules (stores, services, session, pricing, razorpay, ai, whatsapp, push)
   └─ __tests__/commerce.test.ts  only test file (11 tests)
```

Size: ~44.6k lines in `src/` + `scripts/`. Largest files: `CheckoutClient.tsx` (1547), `AccountClient.tsx` (1335), `admin/subscribers` (1320), `NotificationsWorkspace.tsx` (1294), `ShopClient.tsx` (1271), `admin/products/edit` (1072).

## 4. Routing

**Storefront:** `/`, `/shop`, `/categories`, `/category/[slug]`, `/product/[slug]`, `/cart`, `/checkout`, `/login`, `/account`, `/wishlist`, `/about`, `/contact`, `/blog`, `/blog/[slug]`, `/faq`, `/wholesale`, `/terms`, `/privacy`, `/shipping`, `sitemap.ts`, `robots.ts`. No `loading.tsx`, `error.tsx`, `not-found.tsx` or `global-error.tsx` anywhere.

**Admin (cookie-gated by middleware):** dashboard, categories, products (+new, +edit/[id]), ai-studio (standalone page still exists), notifications (+4 sub-pages), blog, pages, banners, spotlight, combos, everyday-needs, orders, wholesale, reviews, customers, subscribers, messages, settings, login.

**API:** see `SECURITY_AND_PERFORMANCE_AUDIT.md` §2 for the public/private matrix.

## 5. Auth & authorization
- Custom HMAC-signed cookie sessions (`src/lib/session.ts`): `drbeepys_admin_session` (12 h), `drbeepys_customer_session` (30 d); httpOnly, SameSite=Lax, Secure in production.
- Passwords: scrypt (`src/lib/password.ts`); legacy plaintext still accepted once and re-hashed.
- **Single admin account, no roles.** The session role is only `"admin" | "customer"`. Master Doc roles (Owner/Admin/Manager/Content Editor/Order Staff) do not exist.
- Google OAuth for customers (`/api/auth/google`, callback) — no `state` parameter.

## 6. State management
- Cart & wishlist: React Context + `localStorage` (`drbeepys_cart`, `drbeepys_wishlist`). No server-side cart, no merge on login.
- Customer profile cached in `localStorage` (`drbeepys_user`).

## 7. Conventions observed
- TypeScript strict; `tsc --noEmit` passes, but 218 `: any` annotations and 61 silent `.catch(() => {})`.
- Store-per-entity pattern in `src/lib/*-store.ts`; API responses shaped `{ success, error?, ... }`.
- Brand tokens in `src/lib/brand-tokens.ts` (colours, name, tagline, logo path) — good foundation, but many components still hard-code hex colours and copy.
