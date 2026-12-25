import { NextRequest, NextResponse } from "next/server";
import { invalidateCatalog } from "@/lib/catalog-cache";
import { checkUploadedImage, randomUploadName, requestTooLarge } from "@/lib/image-upload";
import { log } from "@/lib/logger";
import { saveUpload, StorageNotConfiguredError } from "@/lib/file-storage";
import { UPLOAD_MIME_TYPES } from "@/lib/image-upload";

// POST /api/upload (admin, catalog.manage — enforced by middleware)
// Accepts only real raster images (JPEG, PNG, WebP, AVIF, GIF; verified by content, max 8 MB).
// Stores in Supabase Storage when configured, otherwise local /public/uploads/ for local dev.
export async function POST(req: NextRequest) {
  try {
    if (requestTooLarge(req)) {
      return NextResponse.json({ success: false, error: "Images must be 8 MB or smaller." }, { status: 413 });
    }
    const formData = await req.formData();
    const entry = formData.get("file");
    const check = await checkUploadedImage(entry instanceof File ? entry : null);
    if (!check.ok) {
      return NextResponse.json({ success: false, error: check.error }, { status: check.status });
    }

    const filename = randomUploadName(check.extension);
    const url = await saveUpload("", filename, check.buffer, UPLOAD_MIME_TYPES[check.extension]);

    invalidateCatalog();
    return NextResponse.json({ success: true, url });
  } catch (err: unknown) {
    if (err instanceof StorageNotConfiguredError) {
      return NextResponse.json({ success: false, error: err.message }, { status: 503 });
    }
    log.error("api.upload", err, { message: "Upload error" });
    return NextResponse.json({ success: false, error: "Failed to upload the file." }, { status: 500 });
  }
}
