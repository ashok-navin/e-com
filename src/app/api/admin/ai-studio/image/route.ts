import path from "path";
import { NextRequest, NextResponse } from "next/server";
import { getAdminSession } from "@/lib/session";
import { UPLOAD_MIME_TYPES, UPLOAD_SECURITY_HEADERS } from "@/lib/image-upload";
import { downloadBufferFromSupabase, parseAiProxyUrl } from "@/lib/supabase/storage";

export const dynamic = "force-dynamic";

/**
 * Admin-only stream for private AI Studio buckets (`ai-originals` and `ai-generated-images`).
 * Enforces admin authentication via middleware and session check here.
 */
export async function GET(req: NextRequest) {
  if (!getAdminSession(req)) {
    return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
  }

  const parsed = parseAiProxyUrl(req.nextUrl.pathname + req.nextUrl.search);
  if (!parsed) {
    return NextResponse.json({ success: false, error: "Invalid image reference" }, { status: 400 });
  }

  try {
    const buffer = await downloadBufferFromSupabase(parsed.bucket, parsed.path);
    const ext = path.posix.extname(parsed.path).toLowerCase();
    const contentType = UPLOAD_MIME_TYPES[ext] || "application/octet-stream";

    return new NextResponse(new Uint8Array(buffer), {
      status: 200,
      headers: {
        "Content-Type": contentType,
        "Cache-Control": "private, max-age=3600",
        ...UPLOAD_SECURITY_HEADERS,
      },
    });
  } catch {
    return NextResponse.json({ success: false, error: "Image not found" }, { status: 404 });
  }
}
