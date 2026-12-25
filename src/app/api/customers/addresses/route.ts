import { NextRequest, NextResponse } from "next/server";
import { getCustomerSession } from "@/lib/session";
import { rateLimitAsync } from "@/lib/rate-limit";
import {
  AddressError,
  MAX_ADDRESSES,
  createAddress,
  deleteAddress,
  listAddresses,
  setDefaultAddress,
  updateAddress,
} from "@/lib/addresses-store";
import { log } from "@/lib/logger";

export const dynamic = "force-dynamic";

// Saved delivery addresses of the signed-in customer.
//   GET                                   -> { addresses, max }
//   POST   { label?, fullName, phone, line1, landmark?, city, state, pincode, isDefault? }      -> { address } (201)
//   PUT    { id, label?, fullName, phone, line1, landmark?, city, state, pincode, isDefault? }  -> { address }
//   (the single-line `address` text is composed on the server from the structured parts)
//   PUT    { id, setDefault: true }                                 -> { address }
//   DELETE ?id=<id>  (or { id } in the body)                        -> { success }
// Every call needs a customer session and only reads or changes that customer's own rows.

function unauthorized() {
  return NextResponse.json({ success: false, error: "Please sign in to manage your addresses." }, { status: 401 });
}

function errorResponse(err: unknown, fallback: string) {
  if (err instanceof AddressError) {
    const status = err.code === "not_found" ? 404 : err.code === "limit" ? 409 : 400;
    return NextResponse.json({ success: false, error: err.message, code: err.code }, { status });
  }
  log.error("api.customers.addresses", err, { message: "customers/addresses error" });
  return NextResponse.json({ success: false, error: fallback }, { status: 500 });
}

async function readBody(req: NextRequest): Promise<Record<string, unknown>> {
  try {
    const body = await req.json();
    return body && typeof body === "object" ? (body as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

export async function GET(req: NextRequest) {
  const session = getCustomerSession(req);
  if (!session) return unauthorized();
  try {
    const addresses = await listAddresses(session.sub);
    return NextResponse.json({ success: true, addresses, max: MAX_ADDRESSES });
  } catch (err) {
    return errorResponse(err, "Could not load your saved addresses.");
  }
}

export async function POST(req: NextRequest) {
  const session = getCustomerSession(req);
  if (!session) return unauthorized();
  const limited = await rateLimitAsync(req, "customer-addresses", 60, 10 * 60_000, session.sub);
  if (limited) return limited;
  const body = await readBody(req);
  try {
    const address = await createAddress(session.sub, body);
    return NextResponse.json({ success: true, address }, { status: 201 });
  } catch (err) {
    return errorResponse(err, "Could not save the address. Please try again.");
  }
}

export async function PUT(req: NextRequest) {
  const session = getCustomerSession(req);
  if (!session) return unauthorized();
  const limited = await rateLimitAsync(req, "customer-addresses", 60, 10 * 60_000, session.sub);
  if (limited) return limited;
  const body = await readBody(req);
  const id = typeof body.id === "string" ? body.id.trim() : "";
  if (!id) return NextResponse.json({ success: false, error: "Address id is required." }, { status: 400 });
  try {
    const address =
      body.setDefault === true ? await setDefaultAddress(session.sub, id) : await updateAddress(session.sub, id, body);
    return NextResponse.json({ success: true, address });
  } catch (err) {
    return errorResponse(err, "Could not update the address. Please try again.");
  }
}

export async function DELETE(req: NextRequest) {
  const session = getCustomerSession(req);
  if (!session) return unauthorized();
  const limited = await rateLimitAsync(req, "customer-addresses", 60, 10 * 60_000, session.sub);
  if (limited) return limited;
  let id = (new URL(req.url).searchParams.get("id") || "").trim();
  if (!id) {
    const body = await readBody(req);
    id = typeof body.id === "string" ? body.id.trim() : "";
  }
  if (!id) return NextResponse.json({ success: false, error: "Address id is required." }, { status: 400 });
  try {
    await deleteAddress(session.sub, id);
    return NextResponse.json({ success: true });
  } catch (err) {
    return errorResponse(err, "Could not delete the address. Please try again.");
  }
}
