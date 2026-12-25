import crypto from "crypto";

/** Largest accepted video upload (50 MB). */
export const MAX_VIDEO_UPLOAD_BYTES = 50 * 1024 * 1024;

export const VIDEO_MIME_TYPES: Record<string, string> = {
  ".mp4": "video/mp4",
  ".m4v": "video/mp4",
  ".mov": "video/quicktime",
  ".webm": "video/webm",
};

export type VideoCheck =
  | { ok: true; buffer: Buffer; extension: string; mimeType: string }
  | { ok: false; status: 400 | 413; error: string };

/**
 * Validates an uploaded video file by magic bytes + extension:
 * accepts MP4, M4V, MOV (ISO BMFF `ftyp` box) and WebM (EBML `1A 45 DF A3`) up to 50 MB.
 */
export async function checkUploadedVideo(file: File | null): Promise<VideoCheck> {
  if (!file || typeof file.arrayBuffer !== "function") {
    return { ok: false, status: 400, error: "No video file was uploaded." };
  }
  if (file.size === 0) {
    return { ok: false, status: 400, error: "The uploaded video file is empty." };
  }
  if (file.size > MAX_VIDEO_UPLOAD_BYTES) {
    return { ok: false, status: 413, error: "Videos must be 50 MB or smaller." };
  }

  const buffer = Buffer.from(await file.arrayBuffer());
  if (buffer.length > MAX_VIDEO_UPLOAD_BYTES) {
    return { ok: false, status: 413, error: "Videos must be 50 MB or smaller." };
  }
  if (buffer.length < 12) {
    return { ok: false, status: 400, error: "Invalid or corrupted video file." };
  }

  // Check WebM / Matroska EBML header: 1A 45 DF A3
  const isWebm =
    buffer[0] === 0x1a &&
    buffer[1] === 0x45 &&
    buffer[2] === 0xdf &&
    buffer[3] === 0xa3;

  // Check ISO Base Media File Format (`ftyp` at offset 4) for MP4 / M4V / MOV
  const isIsoBmff = buffer.subarray(4, 8).toString("ascii") === "ftyp";

  if (!isWebm && !isIsoBmff) {
    return {
      ok: false,
      status: 400,
      error: "Unsupported file. Upload an MP4, MOV, M4V, or WebM video.",
    };
  }

  if (isWebm) {
    return { ok: true, buffer, extension: ".webm", mimeType: "video/webm" };
  }

  const origName = (file.name || "").toLowerCase();
  const ext = origName.endsWith(".mov") ? ".mov" : origName.endsWith(".m4v") ? ".m4v" : ".mp4";
  return {
    ok: true,
    buffer,
    extension: ext,
    mimeType: VIDEO_MIME_TYPES[ext] || "video/mp4",
  };
}

export function randomVideoUploadName(extension: string): string {
  return `hl_${Date.now()}_${crypto.randomBytes(6).toString("hex")}${extension}`;
}

export function videoRequestTooLarge(req: { headers: { get(name: string): string | null } }): boolean {
  const declared = Number(req.headers.get("content-length") || 0);
  return declared > MAX_VIDEO_UPLOAD_BYTES + 1024 * 1024;
}
