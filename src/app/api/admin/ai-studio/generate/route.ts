import path from "path";
import { NextRequest, NextResponse, after } from "next/server";
import { getAdminSession } from "@/lib/session";
import { rateLimitAsync } from "@/lib/rate-limit";
import { AI_STYLE_PRESETS, getAiServiceStatus, runAiImageJob } from "@/lib/ai-service";
import { getAiJobByIdFromDb, reserveAiJob } from "@/lib/ai-studio-store";
import { readStoredImage } from "@/lib/file-storage";
import { PROMPT_VERSION, buildImagePrompt, ratesForModel, checkSourceImageUrl, sanitizeArtDirection } from "@/lib/ai-image-rules";

export const dynamic = "force-dynamic";

const fail = (status: number, errorCode: string, error: string, extra: Record<string, unknown> = {}) =>
  NextResponse.json({ success: false, errorCode, error, ...extra }, { status });

/**
 * Starts an AI image job and returns at once (202) with the queued job; the client polls
 * GET /api/admin/ai-studio?id=… until it is "generated" or "failed".
 * Permission ("ai.generate") is enforced in middleware.
 * Body: { originalImageUrl, stylePreset, prompt?, outputSize?, productId?, productName? }
 *    or { jobId } to run an earlier job again with the same settings (creates a new job).
 */
export async function POST(req: NextRequest) {
  const session = getAdminSession(req);
  if (!session) return fail(401, "UNAUTHORIZED", "Unauthorized");

  const maxPerHour = Number(process.env.AI_STUDIO_RATE_LIMIT_PER_HOUR || 10);
  const limited = await rateLimitAsync(req, "ai-studio-generate", maxPerHour, 60 * 60_000);
  if (limited) return limited;

  let body: Record<string, unknown>;
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return fail(400, "BAD_REQUEST", "Invalid request body.");
  }

  const service = getAiServiceStatus();
  if (!service.configured) {
    return NextResponse.json({
      success: false,
      mode: "provision",
      errorCode: "AI_NOT_CONFIGURED",
      message: "AI image generation is not set up yet (OPENAI_API_KEY is missing on the server).",
    });
  }
  if (!ratesForModel(service.model)) {
    return fail(503, "RATES_UNKNOWN", `Token prices for ${service.model} are not configured, so cost can't be tracked.`);
  }

  // "Regenerate" copies an earlier job's settings into a new job (so each attempt keeps its own cost).
  const previous = typeof body.jobId === "string" && body.jobId ? await getAiJobByIdFromDb(body.jobId) : null;
  if (body.jobId && !previous) return fail(404, "NOT_FOUND", "That AI draft no longer exists.");

  const originalImageUrl = String(previous?.originalImageUrl ?? body.originalImageUrl ?? "");
  const stylePreset = String(previous?.stylePreset ?? body.stylePreset ?? "clean-studio");
  const artDirection = sanitizeArtDirection(previous ? previous.prompt : body.prompt);
  const outputSize = (previous?.outputSize ?? body.outputSize) === "1:1" ? "1:1" : "4:3";
  const productId = (previous?.productId ?? (typeof body.productId === "string" ? body.productId.slice(0, 50) : "")) || undefined;
  const productName = (previous?.productName ?? (typeof body.productName === "string" ? body.productName.trim().slice(0, 200) : "")) || undefined;

  const preset = AI_STYLE_PRESETS.find((p) => p.id === stylePreset);
  if (!preset) return fail(400, "BAD_PRESET", "Choose one of the studio styles.");

  // Source photo must be a stored original (public/uploads, public/images or our Blob uploads)
  const source = checkSourceImageUrl(originalImageUrl, path.join(process.cwd(), "public"));
  if (!source.ok) return fail(400, "BAD_SOURCE", source.error);
  if (!(await readStoredImage(source.url).catch(() => null))) {
    return fail(400, "SOURCE_MISSING", "The source photo file was not found. Upload it again.");
  }

  const finalPrompt = buildImagePrompt({ presetTemplate: preset.promptTemplate, artDirection, productName });
  const reserved = await reserveAiJob({
    productId,
    productName,
    originalImageUrl,
    prompt: artDirection,
    stylePreset,
    openaiModel: service.model,
    promptVersion: PROMPT_VERSION,
    finalPrompt,
    outputSize,
    requestedBy: session.email || session.sub,
  });
  if (!reserved.ok) {
    return fail(402, reserved.decision.code, reserved.decision.message);
  }

  // Generation takes up to ~2 minutes; run it after the response so no request is held open.
  const jobId = reserved.job.id;
  const sourceUrl = source.url;
  after(() => runAiImageJob(jobId, sourceUrl));

  return NextResponse.json(
    { success: true, mode: "live", job: reserved.job, message: "Generating. This usually takes under a minute." },
    { status: 202 }
  );
}
