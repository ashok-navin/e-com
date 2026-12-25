import fs from "fs";
import os from "os";
import path from "path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { blobUploadPath, isBlobUploadUrl, uploadPathOf } from "@/lib/stored-image-url";
import { checkSourceImageUrl, isAiGeneratedUrl } from "@/lib/ai-image-rules";
import { isStoredImage } from "@/lib/hero-slide-rules";

const put = vi.fn(async (pathname: string) => ({ url: `https://abc123.public.blob.vercel-storage.com/${pathname}` }));
vi.mock("@vercel/blob", () => ({ put: (...a: unknown[]) => put(...(a as [string])) }));

const BLOB = "https://abc123.public.blob.vercel-storage.com";

describe("Blob upload URLs", () => {
  it("recognises only our https Blob uploads", () => {
    expect(blobUploadPath(`${BLOB}/uploads/hero/a.webp`)).toBe("/uploads/hero/a.webp");
    expect(isBlobUploadUrl(`${BLOB}/uploads/a.jpg?x=1`)).toBe(true);
    expect(isBlobUploadUrl(`http://abc123.public.blob.vercel-storage.com/uploads/a.jpg`)).toBe(false);
    expect(isBlobUploadUrl(`https://evil.example/uploads/a.jpg`)).toBe(false);
    expect(isBlobUploadUrl(`https://abc.public.blob.vercel-storage.com.evil.example/uploads/a.jpg`)).toBe(false);
    expect(isBlobUploadUrl(`${BLOB}/private/a.jpg`)).toBe(false);
    expect(isBlobUploadUrl(`${BLOB}/uploads/../secret.png`)).toBe(false);
    expect(isBlobUploadUrl(`https://user:pw@abc123.public.blob.vercel-storage.com/uploads/a.jpg`)).toBe(false);
    expect(uploadPathOf("/uploads/x.png?v=2")).toBe("/uploads/x.png");
    expect(uploadPathOf("/brand/logo.png")).toBeNull();
  });

  it("hero slides accept Blob banners but not other hosts", () => {
    expect(isStoredImage(`${BLOB}/uploads/hero/a.webp`)).toBe(true);
    expect(isStoredImage(`${BLOB}/uploads/hero/a.svg`)).toBe(false);
    expect(isStoredImage("https://cdn.example/uploads/hero/a.webp")).toBe(false);
  });

  it("AI Studio accepts Blob originals, never Blob AI drafts", () => {
    expect(checkSourceImageUrl(`${BLOB}/uploads/ai-originals/a.png`, "/srv/public")).toEqual({ ok: true, url: `${BLOB}/uploads/ai-originals/a.png` });
    expect(checkSourceImageUrl(`${BLOB}/uploads/ai-generated/ai-1.webp`, "/srv/public").ok).toBe(false);
    expect(checkSourceImageUrl(`${BLOB}/uploads/notes.txt`, "/srv/public").ok).toBe(false);
    expect(checkSourceImageUrl("https://example.com/a.png", "/srv/public").ok).toBe(false);
    expect(checkSourceImageUrl("/uploads/ai-originals/a.png", "/srv/public").ok).toBe(true);
    expect(isAiGeneratedUrl(`${BLOB}/uploads/ai-generated/ai-1.webp`)).toBe(true);
  });
});

describe("saveUpload / readStoredImage", () => {
  let tmp: string;
  let cwd: ReturnType<typeof vi.spyOn>;
  beforeEach(() => {
    tmp = fs.mkdtempSync(path.join(os.tmpdir(), "storage-"));
    cwd = vi.spyOn(process, "cwd").mockReturnValue(tmp);
    put.mockClear();
  });
  afterEach(() => {
    cwd.mockRestore();
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    fs.rmSync(tmp, { recursive: true, force: true });
  });

  it("writes to public/uploads without a Blob token and reads it back", async () => {
    vi.stubEnv("BLOB_READ_WRITE_TOKEN", "");
    vi.stubEnv("VERCEL", "");
    const { saveUpload, readStoredImage, storageMode } = await import("@/lib/file-storage");
    expect(storageMode()).toBe("local");
    const url = await saveUpload("hero", "a.webp", Buffer.from("img"), "image/webp");
    expect(url).toBe("/uploads/hero/a.webp");
    expect(fs.existsSync(path.join(tmp, "public", "uploads", "hero", "a.webp"))).toBe(true);
    expect((await readStoredImage(url))?.toString()).toBe("img");
    expect(await readStoredImage("/uploads/../package.json")).toBeNull();
    expect(await readStoredImage("/src/data/x.json")).toBeNull();
    expect(put).not.toHaveBeenCalled();
  });

  it("refuses to write to Vercel's temporary disk", async () => {
    vi.stubEnv("BLOB_READ_WRITE_TOKEN", "");
    vi.stubEnv("VERCEL", "1");
    const { saveUpload, StorageNotConfiguredError } = await import("@/lib/file-storage");
    await expect(saveUpload("", "a.png", Buffer.from("x"), "image/png")).rejects.toBeInstanceOf(StorageNotConfiguredError);
  });

  it("uploads to Blob with a token, under uploads/<folder>, public and long-cached", async () => {
    vi.stubEnv("BLOB_READ_WRITE_TOKEN", "vercel_blob_rw_abc123_notreal");
    const { saveUpload } = await import("@/lib/file-storage");
    const url = await saveUpload("ai-generated", "ai-1.webp", Buffer.from("x"), "image/webp");
    expect(url).toBe(`${BLOB}/uploads/ai-generated/ai-1.webp`);
    const [pathname, , opts] = put.mock.calls[0] as unknown as [string, Buffer, Record<string, unknown>];
    expect(pathname).toBe("uploads/ai-generated/ai-1.webp");
    expect(opts).toMatchObject({ access: "public", contentType: "image/webp", addRandomSuffix: false });
  });

  it("rejects unsafe file names", async () => {
    vi.stubEnv("BLOB_READ_WRITE_TOKEN", "");
    vi.stubEnv("VERCEL", "");
    const { saveUpload } = await import("@/lib/file-storage");
    await expect(saveUpload("", "../x.png", Buffer.from("x"), "image/png")).rejects.toThrow();
    await expect(saveUpload("", "a/b.png", Buffer.from("x"), "image/png")).rejects.toThrow();
  });

  it("reads only from our own Blob store", async () => {
    vi.stubEnv("BLOB_READ_WRITE_TOKEN", "vercel_blob_rw_abc123_notreal");
    const fetchMock = vi.fn(async () => new Response(Buffer.from("photo"), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    const { readStoredImage } = await import("@/lib/file-storage");
    expect((await readStoredImage(`${BLOB}/uploads/a.png`))?.toString()).toBe("photo");
    expect(await readStoredImage("https://other999.public.blob.vercel-storage.com/uploads/a.png")).toBeNull();
    expect(await readStoredImage("https://example.com/a.png")).toBeNull();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
