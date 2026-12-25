import { NextRequest, NextResponse } from "next/server";
import { rateLimitAsync } from "@/lib/rate-limit";
import {
  getAllMessagesFromDb,
  addMessageToDb,
  updateMessageStatusInDb,
  deleteMessageFromDb,
} from "@/lib/messages-store";
import { log } from "@/lib/logger";

export const dynamic = "force-dynamic";

// GET /api/contact -> List all contact messages
export async function GET() {
  try {
    const messages = await getAllMessagesFromDb();
    const stats = {
      total: messages.length,
      newCount: messages.filter((m) => m.status === "New").length,
      readCount: messages.filter((m) => m.status === "Read").length,
      repliedCount: messages.filter((m) => m.status === "Replied").length,
    };
    return NextResponse.json({ success: true, messages, stats });
  } catch (error: any) {
    log.error("api.contact", error, { message: "GET /api/contact error" });
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}

// POST /api/contact -> Submit a new message from storefront contact form
export async function POST(req: NextRequest) {
  try {
    const limited = await rateLimitAsync(req, "contact", 5, 60 * 60_000);
    if (limited) return limited;

    const body = await req.json();
    const result = await addMessageToDb({
      name: body.name,
      email: body.email,
      phone: body.phone,
      topic: body.topic,
      message: body.message,
    });

    if (!result.success) {
      return NextResponse.json({ success: false, error: result.error }, { status: 400 });
    }

    return NextResponse.json(
      {
        success: true,
        message: "Your message has been sent successfully! Our team will get back to you soon.",
        data: result.message,
      },
      { status: 201 }
    );
  } catch (error: any) {
    log.error("api.contact", error, { message: "POST /api/contact error" });
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}

// PUT /api/contact -> Update message status (e.g. "Read" or "Replied")
export async function PUT(req: NextRequest) {
  try {
    const body = await req.json();
    if (!body.id || !body.status) {
      return NextResponse.json(
        { success: false, error: "Message ID and status are required." },
        { status: 400 }
      );
    }

    const updated = await updateMessageStatusInDb(body.id, body.status);
    if (!updated) {
      return NextResponse.json({ success: false, error: "Message not found." }, { status: 404 });
    }

    return NextResponse.json({ success: true, message: updated });
  } catch (error: any) {
    log.error("api.contact", error, { message: "PUT /api/contact error" });
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}

// DELETE /api/contact?id=... -> Delete a message
export async function DELETE(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const id = searchParams.get("id");

    if (!id) {
      return NextResponse.json({ success: false, error: "Message ID is required." }, { status: 400 });
    }

    const deleted = await deleteMessageFromDb(id);
    if (!deleted) {
      return NextResponse.json({ success: false, error: "Message not found." }, { status: 404 });
    }

    return NextResponse.json({ success: true, message: "Message deleted successfully." });
  } catch (error: any) {
    log.error("api.contact", error, { message: "DELETE /api/contact error" });
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}
