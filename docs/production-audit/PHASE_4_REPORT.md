# Phase 4 report: AI Product Image Studio hardening

Date: 2026-12-01. Scope: roadmap Phase 4 and AI_CAPABILITY_AUDIT §2–3. The optional AI copy assistant was **not** built; it needs client budget approval first.

No live OpenAI call was made. Real image quality, latency and cost are still unverified until the client supplies a key and a budget.

## What changed

| Audit finding | Now |
|---|---|
| A non-local source silently fell back to **text-only** generation, so the output was not the real product | Removed. Generation only **edits a stored original photo**. A remote, missing or AI-made source is refused (`BAD_SOURCE` / `SOURCE_MISSING`). |
| A client-supplied `originalImageUrl` was joined to `public/` with no containment (`/../src/data/…`) | `resolveSourceImagePath` resolves and asserts the path is under `public/uploads` or `public/images`. It rejects traversal (including URL-encoded), protocol-relative URLs, `uploads/ai-generated`, and anything that isn't a JPEG/PNG/WebP/AVIF. |
| A synchronous 60 s request that could exceed host proxy timeouts | **Async job.** `POST /generate` reserves a `queued` job and returns **202** at once. Generation runs after the response via `after()`. The panel polls `GET /api/admin/ai-studio?id=…` until the job is `generated` or `failed`. A job stuck more than 5 minutes (server restart) is reported as failed instead of spinning forever. |
| Cost was a hard-coded `0.04` | Cost comes from **response usage metadata**: text, image-input and output tokens × the model's token rates. The raw `usage` JSON is stored per job. gpt-image-1 list prices are built in and can be overridden with `OPENAI_IMAGE_RATE_TEXT_IN/_IMAGE_IN/_IMAGE_OUT`. An unknown model with no rates is refused, so spending is never untracked. |
| No budget cap | **Monthly budget cap** is set in Admin → Settings → "AI image budget" (Owner/Admin, `settings.manage`). **No default amount:** with no budget, generation is off. The check and the job insert run under a PostgreSQL advisory lock, and running jobs are counted at the most expensive recent price, so parallel clicks can't overshoot. |
| No per-role generate/approve | Generate requires `ai.generate`; approve/reject require `ai.approve` (Owner, Admin, Manager, as the client confirmed). The budget requires `settings.manage`. Enforced in middleware; the panel hides actions the server would refuse. |
| "At least one original stays primary" was not enforced, and the panel's **"Use as Main"** put AI images first | "Use as Main" is removed. Approval **appends** to the gallery and is refused if the product has no original photo. `POST/PUT /api/products` refuses any save whose first image is AI-generated. |
| Free-text prompt could ask for text or claims | Art direction is limited to one line of 300 characters. Every prompt ends with a fixed guard: no text, logos, badges, seals, certification marks, labels, prices, claims or extra products. |
| No prompt versioning | `PROMPT_VERSION` plus the full `final_prompt` are stored on every job, along with `requested_by`, timings, and approved/rejected by and at. |
| `/admin/ai-studio` standalone page, linked from Edit Product | The page now redirects to `/admin/products`. The Edit Product link jumps to the studio panel inside the form. |
| Runtime `CREATE TABLE` in the store | Removed. Migration **006_ai_studio.sql** adds the columns and an `ai_studio_settings` table. |

Also changed:
- Approve, reject and delete use compare-and-set, so there are no double approvals and no approve/reject races.
- Approved and running jobs can't be deleted.
- Uploading a source photo no longer creates an empty job.

### Found and fixed in Phase 3 code
Order numbers are random (32⁵ ≈ 33.5 M per day). A duplicate number would have failed checkout with a 500, even after a successful Razorpay payment. `createOrderInDb` now retries with a new number on `orders_pkey` conflicts, up to 5 attempts. A DB test forces a real collision to prove it. The old uniqueness test drew 2,000 numbers, so it collided about 6% of the time; it now draws 300.

## Files
- **New:**
  - `src/lib/ai-image-rules.ts` (pure rules)
  - `src/components/admin/AiBudgetCard.tsx`
  - `src/app/api/admin/ai-studio/settings/route.ts`
  - `db/migrations/006_ai_studio.sql`
  - `src/__tests__/phase4-ai-studio.test.ts`
  - `src/__tests__/ai-studio.db.test.ts`
  - `src/__tests__/ai-studio-routes.db.test.ts`
- **Rewritten:**
  - `src/lib/ai-studio-store.ts`
  - `generateProductVisual` and the new `runAiImageJob` in `src/lib/ai-service.ts`
  - The generate, approve, reject and list routes
  - `src/app/admin/ai-studio/page.tsx` (now a redirect)
- **Edited:**
  - `ProductAiStudioPanel.tsx`: polling, permissions, budget line, single Approve, per-job cost.
  - Product new/edit pages: approval appends to the gallery.
  - `src/app/api/products/route.ts`: primary-image rule.
  - `src/lib/permissions.ts`: settings rule.
  - `src/types/index.ts`
  - `src/app/admin/settings/page.tsx`
  - `src/lib/order-service.ts`: id retry.
  - Test files: phase1 access matrix, phase3, orders.db.

## Environment variables (names only)
- `OPENAI_API_KEY`: unchanged, server-only.
- `OPENAI_IMAGE_MODEL`: default `gpt-image-1`.
- `OPENAI_IMAGE_RATE_TEXT_IN`, `OPENAI_IMAGE_RATE_IMAGE_IN`, `OPENAI_IMAGE_RATE_IMAGE_OUT`: optional, USD per 1M tokens.
- `AI_STUDIO_RATE_LIMIT_PER_HOUR`: unchanged, default 10.

## Verification
- `tsc --noEmit`: clean.
- `npm run lint`: 0 errors.
- `vitest run` with `TEST_DATABASE_URL`: **120/120**, three runs in a row. Without a DB: 100 passed and 20 DB tests skipped.
- `next build`: compiled successfully.
- Migrations 001–006 apply cleanly to an empty database.
- Manual check on a disposable DB with a dummy key (no OpenAI request was sent):
  - The panel shows spend, budget, status and per-job cost.
  - The Owner approved a draft, and the gallery became `[original, AI]`.
  - Clearing the budget showed "switched off", and `/generate` returned 402 `BUDGET_NOT_SET`.
  - `/admin/ai-studio` redirected to Products.

## Pending client decisions
1. **Monthly AI budget amount.** Generation stays off until it is set.
2. **OpenAI key** for a live quality review of the 4 presets on the 5 products (roadmap test). The built-in gpt-image-1 token prices should be confirmed against the client's OpenAI billing.
3. **Content Editor role.** It holds `ai.generate` but can't open product pages, where the studio now lives. Either give it product access or drop `ai.generate`.
4. **AI copy assistant (optional):** only if a budget is approved.
5. **Storage.** Generated files are still on local disk (`public/uploads/ai-generated`). This needs object storage once hosting is decided, because local files are lost on redeploy or with multiple instances.
