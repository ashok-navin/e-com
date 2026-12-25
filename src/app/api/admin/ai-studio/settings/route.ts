import { NextRequest, NextResponse } from "next/server";
import { getAdminSession } from "@/lib/session";
import { getAiMonthUsage, getAiStudioSettings, updateAiStudioSettings } from "@/lib/ai-studio-store";

export const dynamic = "force-dynamic";

/** AI Studio settings. Reading needs any admin session; changing needs "settings.manage" (middleware). */
export async function GET(req: NextRequest) {
  if (!getAdminSession(req)) return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
  const [settings, usage] = await Promise.all([getAiStudioSettings(), getAiMonthUsage()]);
  return NextResponse.json({ success: true, settings, usage });
}

/** Body: { monthlyBudgetUsd: number | null } — null switches generation off. */
export async function PUT(req: NextRequest) {
  const session = getAdminSession(req);
  if (!session) return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });

  let body: { monthlyBudgetUsd?: unknown };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ success: false, error: "Invalid request body." }, { status: 400 });
  }
  const raw = body.monthlyBudgetUsd;
  let budget: number | null;
  if (raw === null || raw === "") {
    budget = null;
  } else {
    const n = Number(raw);
    if (!Number.isFinite(n) || n < 0 || n > 100_000) {
      return NextResponse.json({ success: false, error: "Enter a monthly budget between $0 and $100,000, or leave it empty." }, { status: 400 });
    }
    budget = Math.round(n * 100) / 100;
  }

  const settings = await updateAiStudioSettings(budget, session.email || session.sub);
  return NextResponse.json({ success: true, settings, usage: await getAiMonthUsage() });
}
