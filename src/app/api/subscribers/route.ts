import { NextRequest, NextResponse } from "next/server";
import { rateLimitAsync } from "@/lib/rate-limit";
import {
  getSubscribersFromDb,
  addSubscriberToDb,
  deleteSubscriberFromDb,
  isSmtpConfiguredFromDb,
} from "@/lib/subscribers-store";
import { log } from "@/lib/logger";

export const dynamic = "force-dynamic";

// GET /api/subscribers -> List subscribers + statistics
export async function GET() {
  try {
    const subscribers = await getSubscribersFromDb();
    const stats = {
      total: subscribers.length,
      active: subscribers.filter((s) => s.status === "Active").length,
      unsubscribed: subscribers.filter((s) => s.status === "Unsubscribed").length,
      fromFooter: subscribers.filter((s) => s.source === "footer").length,
      fromBanner: subscribers.filter((s) => s.source === "community_banner").length,
    };
    const smtpConfigured = await isSmtpConfiguredFromDb();
    return NextResponse.json({ success: true, subscribers, stats, smtpConfigured });
  } catch (error: any) {
    log.error("api.subscribers", error, { message: "GET /api/subscribers error" });
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}

// POST /api/subscribers -> Subscribe new email from storefront or admin
export async function POST(req: NextRequest) {
  try {
    const limited = await rateLimitAsync(req, "subscribe", 10, 60 * 60_000);
    if (limited) return limited;

    const body = await req.json();
    const email = body.email;
    const source = body.source || "footer";

    if (!email) {
      return NextResponse.json(
        { success: false, error: "Email address is required." },
        { status: 400 }
      );
    }

    const result = await addSubscriberToDb(email, source);

    if (!result.success) {
      return NextResponse.json({ success: false, error: result.message }, { status: 400 });
    }

    return NextResponse.json(
      {
        success: true,
        message: result.message,
        subscriber: result.subscriber,
        isDuplicate: result.isDuplicate,
      },
      { status: 201 }
    );
  } catch (error: any) {
    log.error("api.subscribers", error, { message: "POST /api/subscribers error" });
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}

// DELETE /api/subscribers?id=... -> Delete subscriber
export async function DELETE(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const id = searchParams.get("id");

    if (!id) {
      return NextResponse.json(
        { success: false, error: "Subscriber ID is required." },
        { status: 400 }
      );
    }

    const deleted = await deleteSubscriberFromDb(id);
    if (!deleted) {
      return NextResponse.json(
        { success: false, error: "Subscriber not found." },
        { status: 404 }
      );
    }

    return NextResponse.json({ success: true, message: "Subscriber removed successfully." });
  } catch (error: any) {
    log.error("api.subscribers", error, { message: "DELETE /api/subscribers error" });
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}
