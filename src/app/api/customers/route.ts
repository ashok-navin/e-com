import { NextRequest, NextResponse } from "next/server";
import { getOrdersForCustomer } from "@/lib/order-service";
import {
  getCustomersFromDb,
  getCustomerByIdFromDb,
  getCustomerByIdentifierFromDb,
  addCustomerToDb,
  updateCustomerInDb,
  deleteCustomerFromDb,
  stripPassword,
} from "@/lib/customers-store";
import {
  CUSTOMER_COOKIE,
  createToken,
  cookieOptions,
  getAdminSession,
  getCustomerSession,
} from "@/lib/session";
import { validateShippingAddress } from "@/lib/indian-address";
import { rateLimitAsync } from "@/lib/rate-limit";
import { log } from "@/lib/logger";
import { syncCustomerProfileRow, syncCustomerToSupabaseAuth } from "@/lib/supabase/auth-sync";
import { CART_SID_COOKIE, mergeGuestCartIntoCustomer } from "@/lib/cart-store";
import { WISHLIST_SID_COOKIE, mergeGuestWishlistIntoCustomer } from "@/lib/wishlist-store";

export const dynamic = "force-dynamic";

// GET /api/customers
//   ?lookup=<email|phone>  -> public, answers ONLY whether an account exists (no personal data)
//   ?id=<id>               -> admin, or the customer themself
//   (no params)            -> admin only: full list (never includes passwords)
export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const id = searchParams.get("id");
    const lookup =
      searchParams.get("lookup") ||
      searchParams.get("identifier") ||
      searchParams.get("email") ||
      searchParams.get("phone");

    if (lookup) {
      // Stops people from enumerating accounts: 30 lookups per IP per 10 minutes
      const limited = await rateLimitAsync(req, "customer-lookup", 30, 10 * 60_000);
      if (limited) return limited;

      // "exists" means a real account the shopper must log in to: one with a password, or a Google sign-in.
      // A record made automatically for a guest order (no password, or only in order history) is not an
      // account, so a returning guest is never asked for a password they never set.
      const customer = await getCustomerByIdentifierFromDb(lookup);
      const isAccount = !!customer && ((!!customer.password && !customer.id.startsWith("ord-cust-")) || customer.id.startsWith("cust-g-"));
      return NextResponse.json({ success: true, exists: isAccount });
    }

    const isAdmin = !!getAdminSession(req);

    if (id) {
      const session = getCustomerSession(req);
      if (!isAdmin && session?.sub !== id) {
        return NextResponse.json({ success: false, error: "Unauthorized." }, { status: 401 });
      }
      const customer = await getCustomerByIdFromDb(id);
      if (!customer) {
        return NextResponse.json({ success: false, error: "Customer not found" }, { status: 404 });
      }
      return NextResponse.json({ success: true, customer: stripPassword(customer) });
    }

    if (!isAdmin) {
      return NextResponse.json({ success: false, error: "Unauthorized." }, { status: 401 });
    }

    const customers = (await getCustomersFromDb()).map(stripPassword);
    const stats = {
      total: customers.length,
      active: customers.filter((c) => c.status === "Active").length,
      vip: customers.filter((c) => c.status === "VIP").length,
      newCount: customers.filter((c) => c.status === "New").length,
    };

    return NextResponse.json({ success: true, customers, stats });
  } catch (error: any) {
    log.error("api.customers", error, { message: "GET /api/customers error" });
    return NextResponse.json({ success: false, error: "Could not load customers." }, { status: 500 });
  }
}

// POST /api/customers -> Register a new customer and sign them in
export async function POST(req: NextRequest) {
  try {
    // 10 sign-ups per IP per hour
    const limited = await rateLimitAsync(req, "customer-register", 10, 60 * 60_000);
    if (limited) return limited;

    const body = await req.json();

    if (!body.name || typeof body.name !== "string" || !body.name.trim()) {
      return NextResponse.json({ success: false, error: "Full name is required." }, { status: 400 });
    }
    if (!body.email || typeof body.email !== "string" || !body.email.trim()) {
      return NextResponse.json({ success: false, error: "Email address is required." }, { status: 400 });
    }
    if (!body.password || typeof body.password !== "string" || body.password.length < 6) {
      return NextResponse.json(
        { success: false, error: "Password must be at least 6 characters long." },
        { status: 400 }
      );
    }

    // Orders are linked to customers by email. If this email already has a record WITHOUT a password
    // (created automatically for a guest order, or only present in order history), registering it here would
    // hand that person's order history to whoever signs up first. The real owner proves control of the inbox
    // through "Forgot password" instead.
    const existing = await getCustomerByIdentifierFromDb(body.email.trim().toLowerCase());
    if (existing) {
      const hasPassword = !!existing.password && !existing.id.startsWith("ord-cust-");
      return NextResponse.json(
        {
          success: false,
          existed: true,
          error: hasPassword
            ? "An account with this email already exists. Please log in."
            : existing.id.startsWith("cust-g-")
            ? "This email is linked to Google sign-in. Use 'Continue with Google', or 'Forgot password' to set a password."
            : "An order was already placed with this email. Use 'Forgot password' to set a password for your account.",
        },
        { status: 409 }
      );
    }

    const result = await addCustomerToDb({
      name: body.name.slice(0, 150),
      email: body.email,
      phone: typeof body.phone === "string" ? body.phone : undefined,
      password: body.password,
      address: typeof body.address === "string" ? body.address.slice(0, 500) : undefined,
    });

    if (!result.success || !result.customer) {
      // Existing accounts are NOT returned (that would sign anyone in as them): ask them to log in instead
      const exists = !!result.error && result.error.toLowerCase().includes("already exists");
      return NextResponse.json({ success: false, error: result.error, existed: exists }, { status: exists ? 409 : 400 });
    }

    await syncCustomerToSupabaseAuth({
      customer: result.customer,
      plainPassword: body.password,
      signInSession: true,
    });
    await Promise.all([
      mergeGuestCartIntoCustomer(req.cookies.get(CART_SID_COOKIE)?.value, result.customer.id),
      mergeGuestWishlistIntoCustomer(req.cookies.get(WISHLIST_SID_COOKIE)?.value, result.customer.id),
    ]);

    const res = NextResponse.json({ success: true, customer: stripPassword(result.customer) }, { status: 201 });
    res.cookies.set(
      CUSTOMER_COOKIE,
      createToken("customer", result.customer.id, result.customer.email),
      cookieOptions("customer")
    );
    return res;
  } catch (error: any) {
    log.error("api.customers", error, { message: "POST /api/customers error" });
    return NextResponse.json({ success: false, error: "Could not create the account." }, { status: 500 });
  }
}

// PUT /api/customers -> admin may edit anything except the password; a customer may edit only their own profile
export async function PUT(req: NextRequest) {
  try {
    const body = await req.json();
    if (!body.id) {
      return NextResponse.json({ success: false, error: "Customer ID is required." }, { status: 400 });
    }

    const isAdmin = !!getAdminSession(req);
    const session = getCustomerSession(req);
    if (!isAdmin && session?.sub !== body.id) {
      return NextResponse.json({ success: false, error: "Unauthorized." }, { status: 401 });
    }

    const updates: Record<string, unknown> = {};
    for (const key of ["name", "phone", "address"] as const) {
      if (typeof body[key] === "string") updates[key] = body[key].slice(0, 500);
    }
    if (isAdmin && typeof body.status === "string") updates.status = body.status;

    // Structured default address (same rules as checkout and saved addresses). `null` clears it.
    if (body.addressParts === null) {
      updates.addressParts = null;
      if (typeof body.address !== "string") updates.address = "";
    } else if (body.addressParts !== undefined) {
      const result = validateShippingAddress(body.addressParts);
      if (!result.ok) {
        return NextResponse.json({ success: false, error: result.error, field: result.field }, { status: 400 });
      }
      updates.addressParts = result.value;
      delete updates.address; // the single line is composed from the parts
    }

    const updated = await updateCustomerInDb(body.id, updates as any);
    if (!updated) {
      return NextResponse.json({ success: false, error: "Customer not found." }, { status: 404 });
    }
    await syncCustomerProfileRow(updated);

    return NextResponse.json({ success: true, customer: stripPassword(updated) });
  } catch (error: any) {
    log.error("api.customers", error, { message: "PUT /api/customers error" });
    return NextResponse.json({ success: false, error: "Could not update the customer." }, { status: 500 });
  }
}

// DELETE /api/customers?id=... -> admin only (enforced by middleware)
export async function DELETE(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const id = searchParams.get("id");

    if (!id) {
      return NextResponse.json({ success: false, error: "Customer ID is required." }, { status: 400 });
    }

    // Customers with orders are kept: orders are accounting records and reference the customer
    const customer = await getCustomerByIdFromDb(id);
    if (customer) {
      const linked = await getOrdersForCustomer(customer.id, customer.email);
      if (linked.length > 0) {
        return NextResponse.json(
          {
            success: false,
            code: "has_orders",
            error: `This customer has ${linked.length} order(s) and cannot be deleted. Set the customer to Inactive instead.`,
          },
          { status: 409 }
        );
      }
    }

    const deleted = await deleteCustomerFromDb(id);
    if (!deleted) {
      return NextResponse.json({ success: false, error: "Customer not found." }, { status: 404 });
    }

    return NextResponse.json({ success: true, message: "Customer deleted successfully." });
  } catch (error: any) {
    log.error("api.customers", error, { message: "DELETE /api/customers error" });
    return NextResponse.json({ success: false, error: "Could not delete the customer." }, { status: 500 });
  }
}
