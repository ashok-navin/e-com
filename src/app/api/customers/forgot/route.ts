import { NextRequest, NextResponse } from "next/server";
import { getCustomerByIdentifierFromDb, addCustomerToDb } from "@/lib/customers-store";
import { createPasswordReset } from "@/lib/password-resets";
import { sendMail } from "@/lib/mailer";
import { rateLimitAsync } from "@/lib/rate-limit";
import { log } from "@/lib/logger";

export const dynamic = "force-dynamic";

const GENERIC_OK = {
  success: true,
  message: "If an account exists for this email, password reset instructions have been sent.",
};

// POST /api/customers/forgot -> emails a one-hour reset link. Always answers the same way (no account enumeration).
export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const identifier = String(body.identifier || body.email || "").trim();
    if (!identifier) {
      return NextResponse.json(
        { success: false, error: "Please enter your registered email address." },
        { status: 400 }
      );
    }

    // 5 requests per IP + address per hour
    const limited = await rateLimitAsync(req, "customer-forgot", 5, 60 * 60_000, identifier.toLowerCase());
    if (limited) return limited;

    let customer = await getCustomerByIdentifierFromDb(identifier);
    if (!customer || !customer.email) return NextResponse.json(GENERIC_OK);

    // Guest shoppers only exist in order history: create their account record so a password can be set
    if (customer.id.startsWith("ord-cust-")) {
      const created = await addCustomerToDb({
        name: customer.name,
        email: customer.email,
        phone: customer.phone,
        address: customer.address,
      });
      if (!created.success || !created.customer) return NextResponse.json(GENERIC_OK);
      customer = created.customer;
    }

    const token = await createPasswordReset(customer.id, customer.email);
    const base = (process.env.NEXT_PUBLIC_APP_URL || req.nextUrl.origin).replace(/\/$/, "");
    const link = `${base}/login?reset=${token}`;

    await sendMail({
      to: customer.email,
      subject: "Reset your Buddy Craftwork password",
      html: `
        <div style="font-family:sans-serif;max-width:520px;margin:0 auto;padding:24px;border:1px solid #e5e7eb;border-radius:12px">
          <h2 style="color:#0284C7;margin-top:0">Reset your password</h2>
          <p style="color:#374151;font-size:14px;line-height:1.6">Hi ${escapeHtml(customer.name || "there")},<br/>
          we received a request to reset your Buddy Craftwork password. This link works for 1 hour.</p>
          <p><a href="${link}" style="display:inline-block;background:#0284C7;color:#fff;text-decoration:none;padding:12px 22px;border-radius:999px;font-weight:600">Set a new password</a></p>
          <p style="color:#6b7280;font-size:12px">If you did not ask for this, you can ignore this email. Your password stays the same.</p>
        </div>`,
    });

    return NextResponse.json(GENERIC_OK);
  } catch (error: any) {
    log.error("api.customers.forgot", error, { message: "POST /api/customers/forgot error" });
    return NextResponse.json({ success: false, error: "Could not process the request. Please try again." }, { status: 500 });
  }
}

function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c] as string));
}
