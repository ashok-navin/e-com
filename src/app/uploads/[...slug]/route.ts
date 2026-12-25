import { NextRequest, NextResponse } from "next/server";
import fs from "fs";
import path from "path";
import { UPLOAD_MIME_TYPES, UPLOAD_SECURITY_HEADERS, resolveInside } from "@/lib/image-upload";
import { VIDEO_MIME_TYPES } from "@/lib/video-upload";

export const dynamic = "force-dynamic";

const notFound = () =>
  new NextResponse("File Not Found", { status: 404, headers: { ...UPLOAD_SECURITY_HEADERS, "Content-Type": "text/plain" } });

// GET /uploads/<path> -> serves uploaded raster images and highlight videos (with HTTP Range support)
export async function GET(
  req: NextRequest,
  context: { params: Promise<{ slug: string[] }> }
) {
  try {
    const { slug } = await context.params;
    const uploadsDir = path.join(process.cwd(), "public", "uploads");

    const filePath = resolveInside(uploadsDir, slug.join("/"));
    if (!filePath) return notFound();

    const ext = path.extname(filePath).toLowerCase();
    const imageType = UPLOAD_MIME_TYPES[ext];
    const videoType = VIDEO_MIME_TYPES[ext];
    const contentType = imageType || videoType;
    if (!contentType) return notFound();

    let stat: fs.Stats;
    try {
      stat = fs.statSync(filePath);
    } catch {
      return notFound();
    }
    if (!stat.isFile()) return notFound();

    const securityHeaders = videoType
      ? { "X-Content-Type-Options": "nosniff" }
      : UPLOAD_SECURITY_HEADERS;

    const range = req.headers.get("range");
    if (videoType && range) {
      const total = stat.size;
      const match = /^bytes=(\d*)-(\d*)$/.exec(range.trim());
      if (!match) {
        return new NextResponse(null, {
          status: 416,
          headers: { ...securityHeaders, "Content-Range": `bytes */${total}` },
        });
      }
      const start = match[1] ? Number(match[1]) : 0;
      const end = match[2] ? Math.min(Number(match[2]), total - 1) : total - 1;
      if (Number.isNaN(start) || Number.isNaN(end) || start > end || start >= total) {
        return new NextResponse(null, {
          status: 416,
          headers: { ...securityHeaders, "Content-Range": `bytes */${total}` },
        });
      }
      const chunkSize = end - start + 1;
      const buf = Buffer.alloc(chunkSize);
      const fd = fs.openSync(filePath, "r");
      try {
        fs.readSync(fd, buf, 0, chunkSize, start);
      } finally {
        fs.closeSync(fd);
      }
      return new NextResponse(buf, {
        status: 206,
        headers: {
          ...securityHeaders,
          "Content-Type": contentType,
          "Content-Range": `bytes ${start}-${end}/${total}`,
          "Accept-Ranges": "bytes",
          "Content-Length": String(chunkSize),
          "Cache-Control": "public, max-age=86400, stale-while-revalidate=604800",
        },
      });
    }

    const fileBuffer = fs.readFileSync(filePath);
    return new NextResponse(fileBuffer, {
      status: 200,
      headers: {
        ...securityHeaders,
        "Content-Type": contentType,
        ...(videoType ? { "Accept-Ranges": "bytes", "Content-Length": String(stat.size) } : {}),
        "Cache-Control": "public, max-age=86400, stale-while-revalidate=604800",
      },
    });
  } catch (err: unknown) {
    console.error("Error serving uploaded file:", err);
    return new NextResponse("Internal Server Error", { status: 500 });
  }
}
