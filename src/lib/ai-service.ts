import crypto from "crypto";
import OpenAI, { toFile } from "openai";
import sharp from "sharp";
import { computeImageCostUsd, ratesForModel, type ImageUsage } from "./ai-image-rules";
import { updateAiJobInDb } from "./ai-studio-store";
import { readStoredImage, saveUpload } from "./file-storage";

export type AiStylePresetId =
  | "clean-studio"
  | "botanical-lifestyle"
  | "warm-heritage"
  | "minimal-pedestal";

export interface AiStylePreset {
  id: AiStylePresetId;
  label: string;
  description: string;
  promptTemplate: string;
}

export const AI_STYLE_PRESETS: AiStylePreset[] = [
  {
    id: "clean-studio",
    label: "Clean Editorial Studio",
    description: "Warm ivory backdrop with soft studio shadows, preserving exact product identity.",
    promptTemplate:
      "Place this exact product unchanged on a warm cream alabaster studio surface with soft diffused natural lighting, subtle realistic shadows, and zero added text or altered labels.",
  },
  {
    id: "botanical-lifestyle",
    label: "Botanical Lifestyle Scene",
    description: "Natural morning sunlight with subtle fresh neem leaves and linen texture.",
    promptTemplate:
      "Photograph this exact product unchanged on natural travertine stone beside subtle fresh neem leaves and warm linen cloth in soft morning light. Preserve shape, wood grain, and markings faithfully.",
  },
  {
    id: "warm-heritage",
    label: "Luxury Heritage Campaign",
    description: "Rich espresso wood & brushed champagne gold accents for editorial hero visuals.",
    promptTemplate:
      "Present this exact product unchanged in an editorial luxury organic showcase with warm dark walnut wood, subtle brushed gold accents, and soft warm rim lighting.",
  },
  {
    id: "minimal-pedestal",
    label: "Minimal Stone Pedestal",
    description: "Architectural neutral pedestal for clean product gallery consistency.",
    promptTemplate:
      "Display this exact product unchanged on a smooth matte sand-colored stone pedestal with clean minimal composition and soft directional shadows.",
  },
];

export interface AiServiceStatus {
  configured: boolean;
  model: string;
  mode: "live" | "provision";
}

export function getAiServiceStatus(): AiServiceStatus {
  const key = process.env.OPENAI_API_KEY?.trim();
  const model = process.env.OPENAI_IMAGE_MODEL?.trim() || "gpt-image-1";
  return {
    configured: Boolean(key && key.length > 10),
    model,
    mode: key && key.length > 10 ? "live" : "provision",
  };
}

export interface GenerateProductVisualResult {
  success: boolean;
  mode: "live" | "provision";
  generatedImageUrl?: string;
  model: string;
  requestId?: string;
  /** Token usage as returned by OpenAI */
  usage?: ImageUsage;
  /** Cost computed from `usage` and the model's token rates; null when OpenAI sent no usage */
  costUsd?: number | null;
  errorCode?: string;
  message: string;
}

/**
 * Edits the real product photo with OpenAI. There is deliberately no text-to-image fallback:
 * without the stored original the output would not be this product.
 * The caller has already checked `sourceUrl` with checkSourceImageUrl (our own stored original only).
 * The API key never leaves the server; output is optimised with Sharp and stays unapproved.
 */
export async function generateProductVisual(params: {
  sourceUrl: string;
  finalPrompt: string;
  outputSize?: "4:3" | "1:1";
}): Promise<GenerateProductVisualResult> {
  const status = getAiServiceStatus();
  if (!status.configured) {
    return {
      success: false,
      mode: "provision",
      model: status.model,
      errorCode: "AI_NOT_CONFIGURED",
      message: "AI image generation is not set up yet (OPENAI_API_KEY is missing on the server).",
    };
  }
  const rates = ratesForModel(status.model);
  if (!rates) {
    return {
      success: false,
      mode: "live",
      model: status.model,
      errorCode: "RATES_UNKNOWN",
      message: `Token prices for ${status.model} are not configured, so cost can't be tracked. Set OPENAI_IMAGE_RATE_TEXT_IN, _IMAGE_IN and _IMAGE_OUT.`,
    };
  }
  const source = await readStoredImage(params.sourceUrl).catch(() => null);
  if (!source) {
    return { success: false, mode: "live", model: status.model, errorCode: "SOURCE_MISSING", message: "The source photo file no longer exists. Upload it again." };
  }

  let usage: ImageUsage | undefined;
  let requestId: string | undefined;
  try {
    const client = new OpenAI({ apiKey: process.env.OPENAI_API_KEY, timeout: 120_000, maxRetries: 1 });
    const pngBuffer = await sharp(source).rotate().png().resize(1024, 1024, { fit: "inside" }).toBuffer();
    const imageFile = await toFile(pngBuffer, "product.png", { type: "image/png" });
    const { data: response, response: raw } = await client.images
      .edit({ model: status.model, image: imageFile, prompt: params.finalPrompt, size: "1024x1024" })
      .withResponse();
    requestId = raw.headers.get("x-request-id") || undefined;
    usage = response.usage as ImageUsage | undefined;
    const costUsd = computeImageCostUsd(usage, rates);

    const imageBase64 = response.data?.[0]?.b64_json;
    if (!imageBase64) {
      return { success: false, mode: "live", model: status.model, requestId, usage, costUsd, errorCode: "EMPTY_OUTPUT", message: "OpenAI returned no image." };
    }

    // Storefront aspect ratio, WebP
    const targetHeight = params.outputSize === "1:1" ? 1000 : 750;
    const optimizedBuffer = await sharp(Buffer.from(imageBase64, "base64"))
      .resize(1000, targetHeight, { fit: "cover", position: "center" })
      .webp({ quality: 90 })
      .toBuffer();

    const filename = `ai-${Date.now()}-${crypto.randomBytes(4).toString("hex")}.webp`;
    const generatedImageUrl = await saveUpload("ai-generated", filename, optimizedBuffer, "image/webp");

    return {
      success: true,
      mode: "live",
      generatedImageUrl,
      model: status.model,
      requestId,
      usage,
      costUsd,
      message: "Draft ready. Compare it with the original before approving.",
    };
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "OpenAI image generation failed";
    return { success: false, mode: "live", model: status.model, requestId, usage, errorCode: "OPENAI_ERROR", message };
  }
}

/**
 * Runs a queued job to completion (called in the background after the HTTP response is sent).
 * Every outcome is written to the job, including cost when OpenAI billed a failed attempt.
 */
export async function runAiImageJob(jobId: string, sourceUrl: string): Promise<void> {
  const started = await updateAiJobInDb(jobId, { status: "generating", startedAt: new Date().toISOString() }, ["queued"]);
  if (!started) return;
  try {
    const result = await generateProductVisual({
      sourceUrl,
      finalPrompt: started.finalPrompt || started.prompt,
      outputSize: started.outputSize,
    });
    await updateAiJobInDb(
      jobId,
      result.success
        ? {
            status: "generated",
            generatedImageUrl: result.generatedImageUrl,
            openaiModel: result.model,
            openaiRequestId: result.requestId,
            usage: result.usage as Record<string, unknown> | undefined,
            costUsd: result.costUsd ?? undefined,
            errorMessage: undefined,
            finishedAt: new Date().toISOString(),
          }
        : {
            status: "failed",
            openaiModel: result.model,
            openaiRequestId: result.requestId,
            usage: result.usage as Record<string, unknown> | undefined,
            costUsd: result.costUsd ?? undefined,
            errorMessage: result.message,
            finishedAt: new Date().toISOString(),
          },
      ["generating"]
    );
  } catch (err) {
    await updateAiJobInDb(
      jobId,
      { status: "failed", errorMessage: err instanceof Error ? err.message : "Generation failed", finishedAt: new Date().toISOString() },
      ["generating"]
    ).catch(() => {});
  }
}

/**
 * Provision hook for future AI product copy / SEO / blog drafting.
 * Strictly grounded in admin-supplied facts; returns human-review draft only.
 */
export async function generateGroundedDraft(params: {
  kind: "product-description" | "seo" | "blog-outline";
  title: string;
  facts: string[];
}): Promise<{ success: boolean; mode: "live" | "provision"; draft?: string; message: string }> {
  const status = getAiServiceStatus();
  if (!status.configured) {
    return {
      success: false,
      mode: "provision",
      message: "Connect OPENAI_API_KEY to enable AI copy & SEO drafting.",
    };
  }

  try {
    const client = new OpenAI({ apiKey: process.env.OPENAI_API_KEY, timeout: 30_000 });
    const resp = await client.chat.completions.create({
      model: "gpt-4o-mini",
      messages: [
        {
          role: "system",
          content:
            "You write concise, honest editorial copy for Buddy Craftwork. Never invent ingredients, certifications, prices, discounts, or health/medical claims beyond the supplied facts.",
        },
        {
          role: "user",
          content: `Create a ${params.kind} for "${params.title}" using ONLY these approved facts:\n- ${params.facts.join("\n- ")}`,
        },
      ],
      max_tokens: 350,
    });
    return {
      success: true,
      mode: "live",
      draft: resp.choices[0]?.message?.content || "",
      message: "Draft generated for admin review.",
    };
  } catch (err: unknown) {
    return {
      success: false,
      mode: "live",
      message: err instanceof Error ? err.message : "AI draft failed",
    };
  }
}

