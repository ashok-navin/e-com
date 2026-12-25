import { NextRequest, NextResponse } from "next/server";
import { invalidateCatalog } from "@/lib/catalog-cache";
import {
  getStaticPagesFromDb,
  getStaticPageBySlugFromDb,
  updateStaticPageInDb,
} from "@/lib/pages-store";
import { getAdminSession } from "@/lib/session";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const slug = new URL(req.url).searchParams.get("slug");
  if (slug) {
    const page = await getStaticPageBySlugFromDb(slug);
    if (!page) {
      return NextResponse.json({ success: false, error: "Page not found" }, { status: 404 });
    }
    return NextResponse.json({ success: true, page });
  }
  const pages = await getStaticPagesFromDb();
  return NextResponse.json({ success: true, pages });
}

export async function PUT(req: NextRequest) {
  if (!getAdminSession(req)) {
    return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
  }
  const body = await req.json();
  if (!body.slug) {
    return NextResponse.json({ success: false, error: "Page slug is required" }, { status: 400 });
  }
  const updated = await updateStaticPageInDb(body.slug, body);
  if (!updated) {
    return NextResponse.json({ success: false, error: "Page not found" }, { status: 404 });
  }
  invalidateCatalog();
  return NextResponse.json({ success: true, page: updated });
}

