import crypto from "crypto";
import path from "path";
import sharp from "sharp";

/** Largest accepted upload. */
export const MAX_IMAGE_UPLOAD_BYTES = 8 * 1024 * 1024;

/** Raster formats we accept, keyed by sharp's detected format → file extension. */
const FORMAT_EXTENSION: Record<string, string> = {
  jpeg: ".jpg",
  png: ".png",
  webp: ".webp",
  gif: ".gif",
  heif: ".avif", // sharp reports AVIF as "heif" (compression "av1")
};

/** Extensions (and only these) may be served from /uploads. SVG is deliberately absent (it can carry script). */
export const UPLOAD_MIME_TYPES: Record<string, string> = {
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".webp": "image/webp",
  ".gif": "image/gif",
  ".avif": "image/avif",
};

/** Headers for every file served from /uploads: no sniffing, and nothing in it can run if opened directly. */
export const UPLOAD_SECURITY_HEADERS: Record<string, string> = {
  "X-Content-Type-Options": "nosniff",
  "Content-Security-Policy": "default-src 'none'; img-src 'self'; sandbox",
};

export type ImageCheck =
  | { ok: true; buffer: Buffer; format: string; extension: string; width?: number; height?: number }
  | { ok: false; status: 400 | 413; error: string };

/**
 * Validates an uploaded File by its CONTENT (never its name or the client's Content-Type):
 * accepts JPEG, PNG, WebP, AVIF and GIF up to 8 MB; rejects SVG, HTML and everything else.
 */
export async function checkUploadedImage(file: File | null): Promise<ImageCheck> {
  if (!file || typeof file.arrayBuffer !== "function") {
    return { ok: false, status: 400, error: "No image file was uploaded." };
  }
  if (file.size === 0) {
    return { ok: false, status: 400, error: "The uploaded file is empty." };
  }
  if (file.size > MAX_IMAGE_UPLOAD_BYTES) {
    return { ok: false, status: 413, error: "Images must be 8 MB or smaller." };
  }

  const buffer = Buffer.from(await file.arrayBuffer());
  if (buffer.length > MAX_IMAGE_UPLOAD_BYTES) {
    return { ok: false, status: 413, error: "Images must be 8 MB or smaller." };
  }

  const unsupported = {
    ok: false as const,
    status: 400 as const,
    error: "Unsupported file. Upload a JPEG, PNG, WebP, AVIF or GIF image (SVG and other files are not accepted).",
  };

  let meta: Awaited<ReturnType<ReturnType<typeof sharp>["metadata"]>>;
  try {
    meta = await sharp(buffer, { failOn: "error" }).metadata();
  } catch {
    return unsupported;
  }

  const format = meta.format || "";
  if (format === "heif" && meta.compression !== "av1") return unsupported; // HEIC is not web-safe
  const extension = FORMAT_EXTENSION[format];
  if (!extension || !meta.width || !meta.height) return unsupported;

  return { ok: true, buffer, format, extension, width: meta.width, height: meta.height };
}

/** Cheap pre-check before buffering a multipart body: the declared size may exceed the image limit only by form overhead. */
export function requestTooLarge(req: { headers: { get(name: string): string | null } }): boolean {
  const declared = Number(req.headers.get("content-length") || 0);
  return Number.isFinite(declared) && declared > MAX_IMAGE_UPLOAD_BYTES + 64 * 1024;
}

/** Random server-side filename; the client's file name is never used. */
export function randomUploadName(extension: string): string {
  return `${Date.now()}-${crypto.randomBytes(12).toString("hex")}${extension}`;
}

/**
 * Resolves `relative` inside `baseDir` and returns the absolute path, or null when it would escape
 * `baseDir` (path traversal, absolute paths, drive letters) or is the directory itself.
 */
export function resolveInside(baseDir: string, relative: string): string | null {
  if (relative.includes("\0")) return null;
  const base = path.resolve(baseDir);
  const target = path.resolve(base, relative);
  if (target === base || !target.startsWith(base + path.sep)) return null;
  return target;
}
