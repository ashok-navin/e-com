import { NextRequest, NextResponse } from "next/server";
import { invalidateCatalog } from "@/lib/catalog-cache";
import { getAdminSession } from "@/lib/session";
import { rateLimitAsync } from "@/lib/rate-limit";
import { recordAdminAction } from "@/lib/audit-log";
import { importTemplateCsv, IMPORT_MAX_BYTES } from "@/lib/product-import";
import { commitProductImport, previewProductImport, ImportError } from "@/lib/product-import-service";
import { log } from "@/lib/logger";

export const dynamic = "force-dynamic";

/** GET: the CSV template. POST { action: "preview" | "commit", csv }: dry run, or write all valid rows at once. */
export async function GET() {
  return new NextResponse(importTemplateCsv(), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": 'attachment; filename="buddy-craftwork-product-import-template.csv"',
      "Cache-Control": "no-store",
    },
  });
}

export async function POST(req: NextRequest) {
  const admin = getAdminSession(req);
  const actor = admin?.email || admin?.sub || "admin";
  try {
    const declared = Number(req.headers.get("content-length") || 0);
    // JSON escaping can make the body a little bigger than the CSV itself
    if (declared > IMPORT_MAX_BYTES * 2) {
      return NextResponse.json({ success: false, error: "The file is larger than 1 MB. Split it into smaller files." }, { status: 413 });
    }
    let body: any;
    try {
      body = await req.json();
    } catch {
      return NextResponse.json({ success: false, error: "Invalid request." }, { status: 400 });
    }

    if (body?.action === "commit") {
      const limited = await rateLimitAsync(req, "product-import-commit", 10, 60 * 60_000);
      if (limited) return limited;
      const result = await commitProductImport(body.csv, actor);
      if (result.created.length) invalidateCatalog();
      recordAdminAction({
        actorEmail: actor,
        actorRole: admin?.adminRole,
        action: "product.import",
        target: "/api/admin/products-import",
        details: { rows: result.preview.counts.total, created: result.created.length, skipped: result.skipped.length },
        ip: req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || null,
      });
      return NextResponse.json({ success: true, created: result.created, skipped: result.skipped });
    }

    if (body?.action === "preview") {
      const limited = await rateLimitAsync(req, "product-import-preview", 60, 60 * 60_000);
      if (limited) return limited;
      const preview = await previewProductImport(body.csv);
      return NextResponse.json({ success: true, preview });
    }

    return NextResponse.json({ success: false, error: "Unknown action." }, { status: 400 });
  } catch (err) {
    if (err instanceof ImportError) {
      return NextResponse.json({ success: false, error: err.message }, { status: err.status });
    }
    log.error("api.products-import", err, { message: "Product import failed; nothing was saved" });
    return NextResponse.json(
      { success: false, error: "The import failed and nothing was saved. Please try again; if it keeps happening, check the server log." },
      { status: 500 }
    );
  }
}
