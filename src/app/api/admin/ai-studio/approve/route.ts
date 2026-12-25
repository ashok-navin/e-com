import { NextRequest, NextResponse } from "next/server";
import { invalidateCatalog } from "@/lib/catalog-cache";
import { getAdminSession } from "@/lib/session";
import { getAiJobByIdFromDb, updateAiJobInDb } from "@/lib/ai-studio-store";
import { getProductByIdFromDb, updateProductInDb } from "@/lib/products-store";
import { canApproveJob, primaryImageViolation } from "@/lib/ai-image-rules";

export const dynamic = "force-dynamic";

/**
 * Approves a finished AI draft (Owner / Admin / Manager: "ai.approve", enforced in middleware).
 * The image is appended to the product gallery, never placed first: an original photo stays the main image.
 * Body: { jobId, productId? } — productId is only used for a draft made before the product was saved.
 */
export async function PUT(req: NextRequest) {
  const session = getAdminSession(req);
  if (!session) return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });

  try {
    const body = (await req.json()) as { jobId?: unknown; productId?: unknown };
    const jobId = typeof body.jobId === "string" ? body.jobId : "";
    if (!jobId) return NextResponse.json({ success: false, error: "jobId is required" }, { status: 400 });

    const job = await getAiJobByIdFromDb(jobId);
    if (!job) return NextResponse.json({ success: false, error: "AI draft not found" }, { status: 404 });

    const blocked = canApproveJob(job);
    if (blocked) return NextResponse.json({ success: false, error: blocked }, { status: 409 });

    const bodyProductId = typeof body.productId === "string" && body.productId ? body.productId : undefined;
    if (job.productId && bodyProductId && bodyProductId !== job.productId) {
      return NextResponse.json({ success: false, error: "This draft belongs to a different product." }, { status: 400 });
    }
    const targetProductId = job.productId || bodyProductId;

    // Check the gallery rule before approving, so a refused approval leaves nothing half-done
    const product = targetProductId ? await getProductByIdFromDb(targetProductId) : null;
    if (targetProductId && !product) {
      return NextResponse.json({ success: false, error: "Product not found" }, { status: 404 });
    }
    let nextImages: string[] | null = null;
    if (product) {
      const existing = (Array.isArray(product.images) && product.images.length > 0 ? product.images : [product.image]).filter(Boolean);
      if (existing.length === 0) {
        return NextResponse.json(
          { success: false, error: "Add an original product photo before approving AI images; the main photo must be an original." },
          { status: 409 }
        );
      }
      nextImages = existing.includes(job.generatedImageUrl!) ? existing : [...existing, job.generatedImageUrl!];
      const violation = primaryImageViolation(nextImages);
      if (violation) return NextResponse.json({ success: false, error: violation }, { status: 409 });
    }

    // Compare-and-set: only a draft that is still "generated" can be approved (no double approval)
    const approved = await updateAiJobInDb(
      job.id,
      { status: "approved", productId: targetProductId, approvedAt: new Date().toISOString(), approvedBy: session.email || session.sub },
      ["generated"]
    );
    if (!approved) {
      return NextResponse.json({ success: false, error: "This draft was changed by someone else. Refresh and try again." }, { status: 409 });
    }

    if (product && nextImages && nextImages.length !== (product.images?.length ?? 0)) {
      await updateProductInDb(product.id, { images: nextImages });
    }

    invalidateCatalog();
    return NextResponse.json({
      success: true,
      job: approved,
      addedToGallery: Boolean(product),
      message: product
        ? "Approved and added to the gallery. The original photo stays the main image."
        : "Approved. It will be saved with the product.",
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Failed to approve AI image";
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}
