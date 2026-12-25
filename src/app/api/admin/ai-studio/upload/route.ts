import { NextRequest, NextResponse } from "next/server";
import sharp from "sharp";
import { getAdminSession } from "@/lib/session";
import { checkUploadedImage, randomUploadName, requestTooLarge } from "@/lib/image-upload";
import { saveUpload, StorageNotConfiguredError } from "@/lib/file-storage";
import { log } from "@/lib/logger";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  if (!getAdminSession(req)) {
    return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
  }

  try {
    if (requestTooLarge(req)) {
      return NextResponse.json({ success: false, error: "Images must be 8 MB or smaller." }, { status: 413 });
    }
    const formData = await req.formData();
    const entry = formData.get("file");

    // Only real raster images (JPEG, PNG, WebP, AVIF, GIF; checked by content, max 8 MB)
    const check = await checkUploadedImage(entry instanceof File ? entry : null);
    if (!check.ok) {
      return NextResponse.json({ success: false, error: check.error }, { status: check.status });
    }

    // Re-encode as PNG (lossless, capped at 2048px). The file name is random; nothing comes from the client.
    const processed = await sharp(check.buffer)
      .rotate()
      .resize(2048, 2048, { fit: "inside", withoutEnlargement: true })
      .png()
      .toBuffer();
    // Stored as an original. A job is only created when generation starts.
    const url = await saveUpload("ai-originals", randomUploadName(".png"), processed, "image/png");

    return NextResponse.json({ success: true, url }, { status: 201 });
  } catch (err: unknown) {
    if (err instanceof StorageNotConfiguredError) {
      return NextResponse.json({ success: false, error: err.message }, { status: 503 });
    }
    log.error("api.admin.ai-studio.upload", err);
    return NextResponse.json({ success: false, error: "Failed to upload the original image." }, { status: 500 });
  }
}
