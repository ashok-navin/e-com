import { NextRequest, NextResponse } from "next/server";
import { getAdminSession } from "@/lib/session";
import { getAiJobByIdFromDb, updateAiJobInDb } from "@/lib/ai-studio-store";
import { canRejectJob } from "@/lib/ai-image-rules";

export const dynamic = "force-dynamic";

/** Rejects a finished or failed draft ("ai.approve", enforced in middleware). Body: { jobId, reason? } */
export async function PUT(req: NextRequest) {
  const session = getAdminSession(req);
  if (!session) return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });

  try {
    const body = (await req.json()) as { jobId?: unknown; reason?: unknown };
    const jobId = typeof body.jobId === "string" ? body.jobId : "";
    if (!jobId) return NextResponse.json({ success: false, error: "jobId is required" }, { status: 400 });

    const job = await getAiJobByIdFromDb(jobId);
    if (!job) return NextResponse.json({ success: false, error: "AI draft not found" }, { status: 404 });
    const blocked = canRejectJob(job);
    if (blocked) return NextResponse.json({ success: false, error: blocked }, { status: 409 });

    const reason = typeof body.reason === "string" && body.reason.trim() ? body.reason.trim().slice(0, 300) : "Rejected";
    const updated = await updateAiJobInDb(
      jobId,
      { status: "rejected", errorMessage: reason, rejectedAt: new Date().toISOString(), rejectedBy: session.email || session.sub },
      ["generated", "failed"]
    );
    if (!updated) {
      return NextResponse.json({ success: false, error: "This draft was changed by someone else. Refresh and try again." }, { status: 409 });
    }
    return NextResponse.json({ success: true, job: updated });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Failed to reject draft";
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}
