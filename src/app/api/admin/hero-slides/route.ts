import { NextRequest, NextResponse } from "next/server";
import { getAdminSession } from "@/lib/session";
import { invalidateCatalog } from "@/lib/catalog-cache";
import {
  createHeroSlide,
  deleteHeroSlide,
  listHeroSlides,
  reorderHeroSlides,
  setHeroSlideActive,
  updateHeroSlide,
} from "@/lib/hero-slides-store";
import { MAX_SLIDES, RECOMMENDED, MINIMUM, sanitizeSlide } from "@/lib/hero-slide-rules";
import { log } from "@/lib/logger";

export const dynamic = "force-dynamic";

/** Home hero slides admin API ("content.manage", enforced in middleware). */
const fail = (status: number, error: string) => NextResponse.json({ success: false, error }, { status });
const actor = (req: NextRequest) => {
  const s = getAdminSession(req);
  return s?.email || s?.sub || "admin";
};

export async function GET(req: NextRequest) {
  if (!getAdminSession(req)) return fail(401, "Unauthorized");
  try {
    return NextResponse.json({ success: true, slides: await listHeroSlides(), limits: { maxSlides: MAX_SLIDES, recommended: RECOMMENDED, minimum: MINIMUM } });
  } catch (err) {
    log.error("api.admin.hero-slides", err);
    return fail(503, "Slides could not be loaded.");
  }
}

/** Body: the slide fields (see hero-slide-rules sanitizeSlide). */
export async function POST(req: NextRequest) {
  if (!getAdminSession(req)) return fail(401, "Unauthorized");
  const parsed = sanitizeSlide(await req.json().catch(() => null));
  if (!parsed.ok) return fail(400, parsed.error);
  try {
    const slide = await createHeroSlide(parsed.slide, actor(req));
    invalidateCatalog();
    return NextResponse.json({ success: true, slide }, { status: 201 });
  } catch (err) {
    return fail(409, err instanceof Error ? err.message : "Could not save the slide.");
  }
}

/** Body: { id, ...fields } to edit, or { id, isActive } to switch a slide on/off. */
export async function PUT(req: NextRequest) {
  if (!getAdminSession(req)) return fail(401, "Unauthorized");
  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  const id = Number(body?.id);
  if (!body || !Number.isInteger(id) || id <= 0) return fail(400, "Slide id is required.");
  try {
    if (Object.keys(body).length === 2 && typeof body.isActive === "boolean") {
      if (!(await setHeroSlideActive(id, body.isActive, actor(req)))) return fail(404, "Slide not found.");
      invalidateCatalog();
      return NextResponse.json({ success: true });
    }
    const parsed = sanitizeSlide(body);
    if (!parsed.ok) return fail(400, parsed.error);
    const slide = await updateHeroSlide(id, parsed.slide, actor(req));
    if (!slide) return fail(404, "Slide not found.");
    invalidateCatalog();
    return NextResponse.json({ success: true, slide });
  } catch (err) {
    log.error("api.admin.hero-slides", err);
    return fail(500, "Could not save the slide.");
  }
}

/** Body: { order: number[] } (slide ids, first to last). */
export async function PATCH(req: NextRequest) {
  if (!getAdminSession(req)) return fail(401, "Unauthorized");
  const body = (await req.json().catch(() => null)) as { order?: unknown } | null;
  const order = Array.isArray(body?.order) ? body!.order.map(Number).filter((n) => Number.isInteger(n) && n > 0) : [];
  if (!order.length || new Set(order).size !== order.length) return fail(400, "Send the slide ids in their new order.");
  try {
    await reorderHeroSlides(order);
    invalidateCatalog();
    return NextResponse.json({ success: true });
  } catch (err) {
    log.error("api.admin.hero-slides", err);
    return fail(500, "Could not save the order.");
  }
}

export async function DELETE(req: NextRequest) {
  if (!getAdminSession(req)) return fail(401, "Unauthorized");
  const id = Number(new URL(req.url).searchParams.get("id"));
  if (!Number.isInteger(id) || id <= 0) return fail(400, "Slide id is required.");
  try {
    if (!(await deleteHeroSlide(id))) return fail(404, "Slide not found.");
    invalidateCatalog();
    return NextResponse.json({ success: true });
  } catch (err) {
    log.error("api.admin.hero-slides", err);
    return fail(500, "Could not delete the slide.");
  }
}
