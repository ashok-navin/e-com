import sharp from "sharp";
import { NextRequest, NextResponse } from "next/server";
import { getAdminSession } from "@/lib/session";
import { checkUploadedImage, randomUploadName, requestTooLarge } from "@/lib/image-upload";
import { imageQuality } from "@/lib/hero-slide-rules";
import { log } from "@/lib/logger";
import { saveUpload, StorageNotConfiguredError } from "@/lib/file-storage";

export const dynamic = "force-dynamic";

const MAX_WIDTH = 3840; // larger files are reduced (never enlarged) to keep pages fast

/**
 * Uploads one hero image ("content.manage", enforced in middleware). Form fields: file, variant (desktop | mobile).
 * Re-encoded as high-quality WebP at its real size; returns the size and a quality verdict for the admin.
 */
export async function POST(req: NextRequest) {
  if (!getAdminSession(req)) return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
  if (requestTooLarge(req)) return NextResponse.json({ success: false, error: "Images must be 8 MB or smaller." }, { status: 413 });

  try {
    const form = await req.formData();
    const variant = form.get("variant") === "mobile" ? "mobile" : "desktop";
    const entry = form.get("file");
    const check = await checkUploadedImage(entry instanceof File ? entry : null);
    if (!check.ok) return NextResponse.json({ success: false, error: check.error }, { status: check.status });

    const meta = await sharp(check.buffer).rotate().metadata();
    const srcWidth = meta.autoOrient?.width ?? meta.width ?? 0;
    const srcHeight = meta.autoOrient?.height ?? meta.height ?? 0;
    const quality = imageQuality(variant, srcWidth, srcHeight);
    if (!quality.ok) return NextResponse.json({ success: false, error: quality.message }, { status: 422 });

    const out = await sharp(check.buffer)
      .rotate()
      .resize({ width: MAX_WIDTH, withoutEnlargement: true })
      .webp({ quality: 90, smartSubsample: true, effort: 5 })
      .toBuffer({ resolveWithObject: true });

    const url = await saveUpload("hero", randomUploadName(".webp"), out.data, "image/webp");

    return NextResponse.json(
      {
        success: true,
        url,
        width: out.info.width,
        height: out.info.height,
        quality: imageQuality(variant, out.info.width, out.info.height),
      },
      { status: 201 }
    );
  } catch (err) {
    if (err instanceof StorageNotConfiguredError) {
      return NextResponse.json({ success: false, error: err.message }, { status: 503 });
    }
    log.error("api.admin.hero-slides.upload", err);
    return NextResponse.json({ success: false, error: "The image could not be saved." }, { status: 500 });
  }
}
