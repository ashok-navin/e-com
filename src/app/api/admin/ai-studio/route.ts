import { NextRequest, NextResponse } from "next/server";
import { getAdminSession } from "@/lib/session";
import { hasPermission } from "@/lib/permissions";
import { getAiJobsFromDb, getAiJobByIdFromDb, deleteAiJobFromDb, getAiMonthUsage } from "@/lib/ai-studio-store";
import { getAiServiceStatus, AI_STYLE_PRESETS } from "@/lib/ai-service";
import { canDeleteJob, ratesForModel } from "@/lib/ai-image-rules";

export const dynamic = "force-dynamic";

/**
 * GET ?id=…        one job (used to poll a running generation)
 * GET ?productId=… jobs for a product, plus service status, presets, this month's usage and
 *                  what the signed-in admin may do (the UI hides actions the server would refuse).
 */
export async function GET(req: NextRequest) {
  const session = getAdminSession(req);
  if (!session) return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });

  const params = new URL(req.url).searchParams;
  const id = params.get("id");
  if (id) {
    const job = await getAiJobByIdFromDb(id);
    if (!job) return NextResponse.json({ success: false, error: "AI draft not found" }, { status: 404 });
    return NextResponse.json({ success: true, job });
  }

  const productId = params.get("productId") || undefined;
  const [jobs, usage] = await Promise.all([getAiJobsFromDb(productId), getAiMonthUsage()]);
  const serviceStatus = getAiServiceStatus();
  const role = session.adminRole;

  return NextResponse.json({
    success: true,
    serviceStatus: { ...serviceStatus, costTracked: Boolean(ratesForModel(serviceStatus.model)) },
    presets: AI_STYLE_PRESETS.map(({ id: presetId, label, description }) => ({ id: presetId, label, description })),
    usage,
    permissions: {
      generate: hasPermission(role, "ai.generate"),
      approve: hasPermission(role, "ai.approve"),
      manageBudget: hasPermission(role, "settings.manage"),
    },
    jobs,
  });
}

export async function DELETE(req: NextRequest) {
  if (!getAdminSession(req)) return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });

  const id = new URL(req.url).searchParams.get("id");
  if (!id) return NextResponse.json({ success: false, error: "Job ID is required" }, { status: 400 });

  const job = await getAiJobByIdFromDb(id);
  if (!job) return NextResponse.json({ success: false, error: "AI draft not found" }, { status: 404 });
  const blocked = canDeleteJob(job);
  if (blocked) return NextResponse.json({ success: false, error: blocked }, { status: 409 });

  const deleted = await deleteAiJobFromDb(id);
  if (!deleted) return NextResponse.json({ success: false, error: "This draft changed. Refresh and try again." }, { status: 409 });
  return NextResponse.json({ success: true, deleted: true });
}
