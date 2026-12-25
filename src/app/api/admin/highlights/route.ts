import { NextRequest, NextResponse } from "next/server";
import { getAdminSession } from "@/lib/session";
import { invalidateCatalog } from "@/lib/catalog-cache";
import {
  createHighlight,
  deleteHighlight,
  listHighlights,
  reorderHighlights,
  setHighlightActive,
  updateHighlight,
} from "@/lib/highlights-store";
import { log } from "@/lib/logger";

export const dynamic = "force-dynamic";

const fail = (status: number, error: string) => NextResponse.json({ success: false, error }, { status });
const actor = (req: NextRequest) => {
  const s = getAdminSession(req);
  return s?.email || s?.sub || "admin";
};

function isSafeVideoUrl(url: string): boolean {
  const u = url.trim();
  if (!u) return false;
  if (u.startsWith("/uploads/") || u.startsWith("/videos/")) return true;
  try {
    const parsed = new URL(u);
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}

export async function GET(req: NextRequest) {
  if (!getAdminSession(req)) return fail(401, "Unauthorized");
  try {
    const videos = await listHighlights();
    return NextResponse.json({ success: true, videos });
  } catch (err) {
    log.error("api.admin.highlights", err);
    return fail(503, "Highlights could not be loaded.");
  }
}

export async function POST(req: NextRequest) {
  if (!getAdminSession(req)) return fail(401, "Unauthorized");
  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body) return fail(400, "Invalid request body.");

  const title = String(body.title || "").trim();
  const videoUrl = String(body.videoUrl || "").trim();
  const caption = body.caption ? String(body.caption).trim() : undefined;
  const thumbnailUrl = body.thumbnailUrl ? String(body.thumbnailUrl).trim() : undefined;
  const productSlug = body.productSlug ? String(body.productSlug).trim() : undefined;
  const isActive = body.isActive !== false;

  if (!title) return fail(400, "Video title is required.");
  if (!isSafeVideoUrl(videoUrl)) return fail(400, "Please upload a video or enter a valid video URL.");

  try {
    const video = await createHighlight(
      { title, caption, videoUrl, thumbnailUrl, productSlug, isActive },
      actor(req)
    );
    invalidateCatalog();
    return NextResponse.json({ success: true, video }, { status: 201 });
  } catch (err) {
    log.error("api.admin.highlights", err);
    return fail(500, err instanceof Error ? err.message : "Could not save highlight video.");
  }
}

export async function PUT(req: NextRequest) {
  if (!getAdminSession(req)) return fail(401, "Unauthorized");
  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  const id = Number(body?.id);
  if (!body || !Number.isInteger(id) || id <= 0) return fail(400, "Highlight id is required.");

  try {
    if (Object.keys(body).length === 2 && typeof body.isActive === "boolean") {
      const ok = await setHighlightActive(id, body.isActive, actor(req));
      if (!ok) return fail(404, "Highlight not found.");
      invalidateCatalog();
      return NextResponse.json({ success: true });
    }

    const title = body.title !== undefined ? String(body.title).trim() : undefined;
    const videoUrl = body.videoUrl !== undefined ? String(body.videoUrl).trim() : undefined;
    if (title !== undefined && !title) return fail(400, "Video title cannot be empty.");
    if (videoUrl !== undefined && !isSafeVideoUrl(videoUrl)) {
      return fail(400, "Please provide a valid video URL.");
    }

    const updated = await updateHighlight(
      id,
      {
        ...(title !== undefined ? { title } : {}),
        ...(videoUrl !== undefined ? { videoUrl } : {}),
        ...(body.caption !== undefined ? { caption: String(body.caption || "").trim() || undefined } : {}),
        ...(body.thumbnailUrl !== undefined ? { thumbnailUrl: String(body.thumbnailUrl || "").trim() || undefined } : {}),
        ...(body.productSlug !== undefined ? { productSlug: String(body.productSlug || "").trim() || undefined } : {}),
        ...(typeof body.isActive === "boolean" ? { isActive: body.isActive } : {}),
      },
      actor(req)
    );
    if (!updated) return fail(404, "Highlight not found.");
    invalidateCatalog();
    return NextResponse.json({ success: true, video: updated });
  } catch (err) {
    log.error("api.admin.highlights", err);
    return fail(500, "Could not update highlight.");
  }
}

export async function PATCH(req: NextRequest) {
  if (!getAdminSession(req)) return fail(401, "Unauthorized");
  const body = (await req.json().catch(() => null)) as { order?: unknown } | null;
  const order = Array.isArray(body?.order)
    ? body.order.map(Number).filter((n) => Number.isInteger(n) && n > 0)
    : [];
  if (!order.length || new Set(order).size !== order.length) {
    return fail(400, "Send the highlight ids in their new order.");
  }
  try {
    await reorderHighlights(order);
    invalidateCatalog();
    return NextResponse.json({ success: true });
  } catch (err) {
    log.error("api.admin.highlights", err);
    return fail(500, "Could not reorder highlights.");
  }
}

export async function DELETE(req: NextRequest) {
  if (!getAdminSession(req)) return fail(401, "Unauthorized");
  const id = Number(new URL(req.url).searchParams.get("id"));
  if (!Number.isInteger(id) || id <= 0) return fail(400, "Highlight id is required.");
  try {
    const ok = await deleteHighlight(id);
    if (!ok) return fail(404, "Highlight not found.");
    invalidateCatalog();
    return NextResponse.json({ success: true });
  } catch (err) {
    log.error("api.admin.highlights", err);
    return fail(500, "Could not delete highlight.");
  }
}
