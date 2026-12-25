import path from "path";
import type { AiImageJob } from "@/types";
import { blobUploadPath } from "./stored-image-url";

/**
 * AI Product Image Studio rules (Phase 4). Pure functions only, so every rule is unit-tested
 * without a database, a file system or an OpenAI key.
 */

/** Bump whenever the fixed prompt wording below changes; stored on every job. */
export const PROMPT_VERSION = "2026-12-01.1";

/** Where generated drafts are written. Anything under here is AI output, never an original. */
export const AI_GENERATED_PREFIX = "/uploads/ai-generated/";

/** Public folders a source photo may come from (product uploads, AI-studio originals, catalogue images). */
const SOURCE_ROOTS = ["uploads", "images"];
const SOURCE_EXTENSIONS = new Set([".png", ".jpg", ".jpeg", ".webp", ".avif"]);

/** Max length of the optional art-direction text an admin can add to a preset. */
export const ART_DIRECTION_MAX = 300;

/** A job still "queued"/"generating" after this long is treated as failed (server restarted mid-job). */
export const STALE_JOB_MS = 5 * 60_000;

export function isAiGeneratedUrl(url: unknown): boolean {
  if (typeof url !== "string") return false;
  const clean = url.split(/[?#]/)[0].replace(/\\/g, "/");
  if (clean.includes(AI_GENERATED_PREFIX) || clean.includes("/ai-generated/")) return true;
  if (url.includes("bucket=ai-generated-images")) return true;
  return false;
}

export type SourceCheck = { ok: true; absPath: string } | { ok: false; error: string };

/**
 * Resolves a source-photo URL to a file inside public/uploads or public/images.
 * Rejects remote URLs, traversal ("/../src/data/…"), AI output (no AI-on-AI drift) and non-raster files.
 * The caller still checks that the file exists.
 */
export function resolveSourceImagePath(url: unknown, publicDir: string): SourceCheck {
  if (typeof url !== "string" || !url.trim()) {
    return { ok: false, error: "Choose a source photo first." };
  }
  const raw = url.trim();
  if (!raw.startsWith("/") || raw.startsWith("//")) {
    return { ok: false, error: "The source must be a photo stored on this site. Upload it with “Upload source” first." };
  }
  let decoded: string;
  try {
    decoded = decodeURIComponent(raw.split(/[?#]/)[0]);
  } catch {
    return { ok: false, error: "The source photo address is not valid." };
  }
  if (decoded.includes("\0")) return { ok: false, error: "The source photo address is not valid." };
  if (isAiGeneratedUrl(decoded)) {
    return { ok: false, error: "AI drafts can't be used as a source. Pick an original product photo." };
  }

  const root = path.resolve(publicDir);
  const abs = path.resolve(root, "." + path.posix.normalize(decoded.replace(/\\/g, "/")));
  const rel = path.relative(root, abs);
  const firstSegment = rel.split(path.sep)[0];
  const inside = rel !== "" && !rel.startsWith("..") && !path.isAbsolute(rel) && SOURCE_ROOTS.includes(firstSegment);
  if (!inside) {
    return { ok: false, error: "The source must be a product photo stored on this site." };
  }
  if (abs.startsWith(path.resolve(root, "uploads", "ai-generated") + path.sep)) {
    return { ok: false, error: "AI drafts can't be used as a source. Pick an original product photo." };
  }
  if (!SOURCE_EXTENSIONS.has(path.extname(abs).toLowerCase())) {
    return { ok: false, error: "The source must be a JPEG, PNG, WebP or AVIF photo." };
  }
  return { ok: true, absPath: abs };
}

/**
 * Source-photo check for both storage kinds: a local "/uploads/…" or "/images/…" file (same rules as
 * resolveSourceImagePath), or one of this site's Vercel Blob uploads (never AI output, raster only).
 * Returns the URL to read the photo from.
 */
export function checkSourceImageUrl(url: unknown, publicDir: string): { ok: true; url: string } | { ok: false; error: string } {
  const blobPath = blobUploadPath(url);
  if (blobPath) {
    if (isAiGeneratedUrl(blobPath)) return { ok: false, error: "AI drafts can't be used as a source. Pick an original product photo." };
    if (!SOURCE_EXTENSIONS.has(path.posix.extname(blobPath).toLowerCase())) {
      return { ok: false, error: "The source must be a JPEG, PNG, WebP or AVIF photo." };
    }
    return { ok: true, url: (url as string).split(/[?#]/)[0] };
  }
  const local = resolveSourceImagePath(url, publicDir);
  if (!local.ok) return local;
  return { ok: true, url: (url as string).trim().split(/[?#]/)[0] };
}

/**
 * "At least one original photo stays primary": the first product image must be an original,
 * so an AI draft can be an extra gallery image but never the main photo.
 * Returns an error message, or null when the image list is fine.
 */
export function primaryImageViolation(images: unknown, image?: unknown): string | null {
  const list = Array.isArray(images) ? images.filter((u): u is string => typeof u === "string" && u.trim() !== "") : [];
  const primary = list[0] ?? (typeof image === "string" && image.trim() ? image : undefined);
  if (!primary) return null;
  if (isAiGeneratedUrl(primary)) {
    return "The main product photo must be an original photo, not an AI image. Move an original photo to first place.";
  }
  return null;
}

/** Cleans optional admin art direction: one line, bounded length. */
export function sanitizeArtDirection(text: unknown): string {
  if (typeof text !== "string") return "";
  return text.replace(/\s+/g, " ").trim().slice(0, ART_DIRECTION_MAX);
}

/** Fixed rules appended to every prompt (part of PROMPT_VERSION). */
export const PROMPT_GUARD =
  "Keep the product exactly as in the photo: same shape, colour, material, markings and packaging. " +
  "Do not add any text, words, numbers, logos, badges, seals, certification marks, labels, prices or claims. " +
  "Do not add other products.";

export function buildImagePrompt(params: { presetTemplate: string; artDirection?: string; productName?: string }): string {
  return [
    params.presetTemplate.trim(),
    sanitizeArtDirection(params.artDirection),
    params.productName ? `The product is: ${sanitizeArtDirection(params.productName).slice(0, 120)}.` : "",
    PROMPT_GUARD,
  ]
    .filter(Boolean)
    .join(" ");
}

/* ───────────── Cost (from the provider's usage metadata) ───────────── */

export interface ImageUsage {
  input_tokens?: number;
  output_tokens?: number;
  input_tokens_details?: { text_tokens?: number; image_tokens?: number };
}

/** USD per 1M tokens. */
export interface ImageTokenRates {
  textInput: number;
  imageInput: number;
  imageOutput: number;
}

/**
 * Published OpenAI list prices for gpt-image-1 (USD per 1M tokens). Override with
 * OPENAI_IMAGE_RATE_TEXT_IN / _IMAGE_IN / _IMAGE_OUT if OpenAI changes them or another model is used.
 */
const KNOWN_RATES: Record<string, ImageTokenRates> = {
  "gpt-image-1": { textInput: 5, imageInput: 10, imageOutput: 40 },
};

function envRate(env: Record<string, string | undefined>, key: string): number | null {
  const v = env[key];
  if (v === undefined || v.trim() === "") return null;
  const n = Number(v);
  return Number.isFinite(n) && n >= 0 ? n : null;
}

/** Token rates for a model, or null when they are unknown (then generation is refused: cost can't be tracked). */
export function ratesForModel(model: string, env: Record<string, string | undefined> = process.env): ImageTokenRates | null {
  const t = envRate(env, "OPENAI_IMAGE_RATE_TEXT_IN");
  const i = envRate(env, "OPENAI_IMAGE_RATE_IMAGE_IN");
  const o = envRate(env, "OPENAI_IMAGE_RATE_IMAGE_OUT");
  if (t !== null && i !== null && o !== null) return { textInput: t, imageInput: i, imageOutput: o };
  return KNOWN_RATES[model] ?? null;
}

/** Cost in USD from the response's usage block, rounded to 4 decimals; null when usage is missing. */
export function computeImageCostUsd(usage: ImageUsage | undefined | null, rates: ImageTokenRates): number | null {
  if (!usage || typeof usage.output_tokens !== "number") return null;
  const textIn = usage.input_tokens_details?.text_tokens ?? 0;
  const imageIn = usage.input_tokens_details?.image_tokens ?? Math.max(0, (usage.input_tokens ?? 0) - textIn);
  const cost = (textIn * rates.textInput + imageIn * rates.imageInput + usage.output_tokens * rates.imageOutput) / 1_000_000;
  return Math.round(cost * 10_000) / 10_000;
}

/* ───────────── Monthly budget ───────────── */

export type BudgetDecision = { allowed: true } | { allowed: false; code: "BUDGET_NOT_SET" | "BUDGET_REACHED"; message: string };

/**
 * May one more generation start this month?
 * Jobs already running are counted at `reservePerJobUsd` (the most expensive recent job) so that
 * several clicks at once can't overshoot the cap.
 */
export function budgetDecision(params: {
  budgetUsd: number | null | undefined;
  spentUsd: number;
  inFlight: number;
  reservePerJobUsd: number;
}): BudgetDecision {
  const budget = params.budgetUsd;
  if (budget === null || budget === undefined || !Number.isFinite(budget) || budget <= 0) {
    return {
      allowed: false,
      code: "BUDGET_NOT_SET",
      message: "Set a monthly AI budget in Settings before generating images.",
    };
  }
  const committed = params.spentUsd + params.reservePerJobUsd * (params.inFlight + 1);
  if (params.spentUsd >= budget || committed > budget) {
    return {
      allowed: false,
      code: "BUDGET_REACHED",
      message: `This month's AI budget ($${budget.toFixed(2)}) has been reached. It resets on the 1st, or an Owner/Admin can raise it in Settings.`,
    };
  }
  return { allowed: true };
}

/** First instant of the current calendar month (server time). */
export function monthStart(now: Date = new Date()): Date {
  return new Date(now.getFullYear(), now.getMonth(), 1);
}

/* ───────────── Job state gates ───────────── */

export function canApproveJob(job: Pick<AiImageJob, "status" | "generatedImageUrl">): string | null {
  if (job.status !== "generated") {
    return job.status === "approved" ? "This image is already approved." : "Only a finished draft can be approved.";
  }
  if (!job.generatedImageUrl || !isAiGeneratedUrl(job.generatedImageUrl)) return "This draft has no generated image.";
  return null;
}

export function canRejectJob(job: Pick<AiImageJob, "status">): string | null {
  return job.status === "generated" || job.status === "failed" ? null : "Only a finished or failed draft can be rejected.";
}

export function canDeleteJob(job: Pick<AiImageJob, "status">): string | null {
  if (job.status === "approved") return "Approved images are kept as a record. Remove the image from the product gallery instead.";
  if (job.status === "queued" || job.status === "generating") return "Wait for this draft to finish before deleting it.";
  return null;
}

/** A queued/generating job whose worker died (restart, timeout) is reported as failed instead of spinning forever. */
export function isStaleJob(job: Pick<AiImageJob, "status" | "startedAt" | "createdAt">, now: number = Date.now()): boolean {
  if (job.status !== "queued" && job.status !== "generating") return false;
  const since = Date.parse(job.startedAt || job.createdAt);
  return Number.isFinite(since) && now - since > STALE_JOB_MS;
}
