import { NextRequest, NextResponse } from "next/server";
import { getProductsFromDb } from "@/lib/catalog-cache";
import { getStoreSettingsFromDb } from "@/lib/store-settings";
import { rateLimitAsync } from "@/lib/rate-limit";
import { log } from "@/lib/logger";
import { sanitizeMessages } from "@/lib/assistant/prompt";
import { startReply } from "@/lib/assistant/service";
import { isAssistantEnabled } from "@/lib/assistant/config";

export const dynamic = "force-dynamic";

/**
 * Public shopping assistant. Streams newline-delimited JSON:
 *   {"type":"delta","text":"..."} … then {"type":"done","products":[...]} or {"type":"error","message":"..."}
 * Nothing is stored; message text is never logged.
 */
export async function POST(req: NextRequest) {
  if (!isAssistantEnabled()) {
    return NextResponse.json({ success: false, error: "The assistant is not available right now." }, { status: 503 });
  }

  const limited =
    (await rateLimitAsync(req, "assistant-burst", 12, 60 * 1000)) ||
    (await rateLimitAsync(req, "assistant-day", 150, 24 * 60 * 60 * 1000));
  if (limited) return limited;

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ success: false, error: "Invalid request." }, { status: 400 });
  }
  const b = (body || {}) as { messages?: unknown; viewing?: unknown; cart?: unknown };
  const parsed = sanitizeMessages(b.messages);
  if (!parsed.ok) return NextResponse.json({ success: false, error: parsed.error }, { status: 400 });

  const viewingSlug = typeof b.viewing === "string" ? b.viewing.slice(0, 120) : undefined;
  const cartSlugs = Array.isArray(b.cart) ? b.cart.filter((s): s is string => typeof s === "string").map((s) => s.slice(0, 120)) : [];

  let reply;
  try {
    const [products, settings] = await Promise.all([getProductsFromDb("published"), getStoreSettingsFromDb()]);
    reply = await startReply({
      messages: parsed.messages,
      products,
      facts: {
        storeName: settings.storeName || "Buddy Craftwork",
        freeShippingMin: settings.freeShippingMinAmount,
        contactPhone: settings.storePhone || undefined,
        contactEmail: settings.storeEmail || undefined,
      },
      shopper: { viewingSlug, cartSlugs },
      signal: req.signal,
    });
  } catch (err) {
    log.error("assistant.start_failed", err, { status: (err as { status?: number })?.status });
    return NextResponse.json({ success: false, error: "The assistant is busy right now. Please try again in a moment." }, { status: 502 });
  }

  const encoder = new TextEncoder();
  const line = (o: unknown) => encoder.encode(JSON.stringify(o) + "\n");
  const stream = new ReadableStream({
    async start(controller) {
      let full = "";
      try {
        for await (const text of reply.chunks) {
          full += text;
          controller.enqueue(line({ type: "delta", text }));
        }
        controller.enqueue(line({ type: "done", style: reply.style, products: reply.cardsFor(full) }));
        log.info("assistant.reply", { style: reply.style, chars: full.length });
      } catch (err) {
        if (!req.signal.aborted) {
          log.error("assistant.stream_failed", err);
          controller.enqueue(line({ type: "error", message: "Sorry, I lost my train of thought. Please try again." }));
        }
      } finally {
        controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "application/x-ndjson; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
