# AI Capability Audit

No live AI calls were made during the audit (no `OPENAI_API_KEY` used). Behaviour is derived from code; runtime state was "provision mode".

## 1. Inventory — real vs placeholder

| # | Capability | Status | Evidence |
|---|---|---|---|
| 1 | AI Product Image Studio embedded in Add/Edit Product | **Partially functional (code complete, unverified live)** | `src/components/admin/ProductAiStudioPanel.tsx` (536 lines) mounted in `src/app/admin/products/new/page.tsx:524` and `edit/[id]/page.tsx:630` |
| 2 | Original image preservation | **Functional** | Upload stored under `public/uploads/ai-originals/` (`api/admin/ai-studio/upload/route.ts`); approval appends, never replaces (`approve/route.ts:42-55`) |
| 3 | Preview & compare with original | **Partially** — side-by-side original/generated thumbnails in panel (`ProductAiStudioPanel.tsx:446-460`); no zoom/slider comparison | — |
| 4 | Manual approve / reject | **Functional** — status `generated` → `approved`/`rejected`; `approvedBy`/`approvedAt` recorded | `approve/route.ts:35-40`, `reject/route.ts:20` |
| 5 | Regenerate | **Functional** (re-uses job) | `ProductAiStudioPanel.tsx:127-160` |
| 6 | Style presets | **Functional** — 4 presets with identity-preservation wording | `src/lib/ai-service.ts:19-48` |
| 7 | Output optimisation | **Functional** — Sharp → 1000×1000/750 WebP q90 | `ai-service.ts:164-170` |
| 8 | Usage/cost tracking | **Placeholder** — `estimatedCostUsd: 0.04` hard-coded constant, no token/size-based cost, no budget cap, no usage dashboard | `ai-service.ts:183` |
| 9 | Rate limit | **Partial** — in-memory per-IP, `AI_STUDIO_RATE_LIMIT_PER_HOUR` (default 10); resets on restart; not per-admin, no daily/monthly budget | `generate/route.ts:19`, `src/lib/rate-limit.ts` |
| 10 | Timeout / failure handling | **Partial** — 60 s timeout, job marked `failed` with message; no retry/backoff; synchronous request (blocks HTTP up to 60 s; can exceed host proxy timeouts) | `ai-service.ts:116`, `generate/route.ts:60-78` |
| 11 | Standalone AI Studio page | **Still present** — `/admin/ai-studio` (456 lines). Not in sidebar, but the Edit Product page links to it (`edit/[id]/page.tsx:407`). Master Doc §20.1: must not be a separate destination | — |
| 12 | Role restriction (who may generate/approve) | **Missing** — any admin session; no role model | `middleware.ts`, `session.ts` |
| 13 | AI product copy assistant | **Stub only** — `generateGroundedDraft()` exists (`ai-service.ts:202-247`, gpt-4o-mini) but is **not called anywhere** | grep: no callers |
| 14 | AI blog/content assistant | **Missing** | — |
| 15 | AI shopping assistant / chat | **Missing** (none in storefront) | — |
| 16 | AI / semantic search | **Missing** — client-side substring search only (`src/components/shop/SearchModal.tsx`) | — |
| 17 | Recommendations | **Rule-based only** (related by category on PDP) — acceptable per Master Doc ("start with rules") | `src/app/product/[slug]/page.tsx` |
| 18 | AI sales insights / agents | **Missing** (correctly out of scope) | — |

## 2. Security & correctness concerns

| Sev | Issue | Evidence | Recommendation |
|---|---|---|---|
| High | **Non-local source image silently falls back to text-only generation** (`images.generate`) — output is not derived from the real product photo, so product identity is *not* preserved, contrary to §20.1. | `ai-service.ts:122-147` (edit only when `localPath` exists) | Refuse generation unless the source is a stored original; never use pure text-to-image for product shots. |
| Medium | `originalImageUrl` is client-supplied and joined to `public/` without containment check → `"/../src/data/..."` resolves outside `public/` (admin-only; Sharp rejects non-images, but file is read). | `ai-service.ts:122-126` | Resolve and assert path is under `public/uploads/ai-originals`. |
| Medium | Free-text `prompt` from admin is appended to preset; no guard against adding text/claims to images ("Clinically proven", fake certification marks). | `generate/route.ts:23`, `ai-service.ts:93-94` | Keep presets only, or append a fixed negative instruction + human review checklist. |
| Medium | No storefront labelling of AI imagery; no guarantee ≥1 real photo remains first in gallery (approval appends, but admin can later reorder/remove originals). | `approve/route.ts` | Enforce "primary image must be an original" in product save validation. |
| Low | Key handling is correct: `OPENAI_API_KEY` server-only; no `NEXT_PUBLIC_` exposure found. | grep | ✅ keep |
| Low | Jobs stored in DB table `ai_image_jobs` created at runtime + JSON fallback `src/data/ai-image-jobs.json`; generated files on local disk (lost on redeploy/multi-instance). | `ai-studio-store.ts:30-40` | Move binaries to object storage (Supabase Storage) once hosting is confirmed. |
| Low | Model default `gpt-image-1` via env `OPENAI_IMAGE_MODEL`; no record of prompt *version*. | `ai-service.ts:58` | Add `promptVersion` to job record (Master Doc §9). |

## 3. What genuinely needs implementation (priority order)

1. **Harden the existing Image Studio** (Phase 4): source-image containment, refuse text-only fallback, async job execution (queue/polling) instead of a 60 s blocking request, real cost tracking from response metadata, monthly budget cap configurable in Settings, role permission "can generate / can approve".
2. **Remove `/admin/ai-studio` as a destination** (redirect to Products) and drop the link from Edit Product.
3. **AI product copy assistant** (optional per doc) — wire existing `generateGroundedDraft` into the product form with "draft only, requires approval" state. Only after client approves budget.
4. Do **not** build: shopping assistant, semantic search, agents, AI insights — Master Doc marks these Future; catalogue has 5 products, so PostgreSQL full-text search is sufficient.

## 4. Verification blocked
- Live generation quality, latency and real cost: **blocked** — requires client-approved OpenAI key and budget.
