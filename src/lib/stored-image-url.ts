/**
 * Recognises image addresses this site stored itself (pure, unit-tested, safe for client code).
 *  - local disk (development / self-hosting): "/uploads/…"
 *  - Vercel Blob (production on Vercel):      "https://<store>.public.blob.vercel-storage.com/uploads/…"
 * Both keep the same "/uploads/<folder>/<file>" path, so rules written for one work for the other.
 */

const BLOB_HOST = /^[a-z0-9]+\.public\.blob\.vercel-storage\.com$/i;

/**
 * For a Vercel Blob URL of ours, its path ("/uploads/hero/x.webp"); otherwise null.
 * Only https, only the public Blob domain, only under /uploads/, no traversal or odd characters.
 */
export function blobUploadPath(url: unknown): string | null {
  if (typeof url !== "string" || url.length > 500) return null;
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    return null;
  }
  if (u.protocol !== "https:" || u.username || u.password || u.port || !BLOB_HOST.test(u.hostname)) return null;
  const p = u.pathname;
  if (!/^\/uploads\/[A-Za-z0-9_\-./]+$/.test(p) || p.includes("..") || p.includes("//")) return null;
  return p;
}

export function isBlobUploadUrl(url: unknown): boolean {
  return blobUploadPath(url) !== null;
}

/** The "/uploads/…" path of any stored upload (local or Blob), ignoring query strings; otherwise null. */
export function uploadPathOf(url: unknown): string | null {
  if (typeof url !== "string") return null;
  if (url.startsWith("/uploads/")) return url.split(/[?#]/)[0];
  return blobUploadPath(url);
}
