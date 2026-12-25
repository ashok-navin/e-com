import { NextRequest, NextResponse } from "next/server";
import { getAdminSession } from "@/lib/session";
import { saveUpload, StorageNotConfiguredError } from "@/lib/file-storage";
import { checkUploadedVideo, randomVideoUploadName, videoRequestTooLarge } from "@/lib/video-upload";
import { log } from "@/lib/logger";

export const dynamic = "force-dynamic";

// POST /api/admin/highlights/upload -> accepts MP4, MOV, M4V, WebM up to 50 MB
export async function POST(req: NextRequest) {
  if (!getAdminSession(req)) {
    return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
  }
  try {
    if (videoRequestTooLarge(req)) {
      return NextResponse.json({ success: false, error: "Videos must be 50 MB or smaller." }, { status: 413 });
    }
    const formData = await req.formData();
    const entry = formData.get("file");
    const check = await checkUploadedVideo(entry instanceof File ? entry : null);
    if (!check.ok) {
      return NextResponse.json({ success: false, error: check.error }, { status: check.status });
    }

    const filename = randomVideoUploadName(check.extension);
    const url = await saveUpload("highlights", filename, check.buffer, check.mimeType);
    return NextResponse.json({ success: true, url });
  } catch (err: unknown) {
    if (err instanceof StorageNotConfiguredError) {
      return NextResponse.json({ success: false, error: err.message }, { status: 503 });
    }
    log.error("api.admin.highlights.upload", err);
    return NextResponse.json({ success: false, error: "Failed to upload video." }, { status: 500 });
  }
}
