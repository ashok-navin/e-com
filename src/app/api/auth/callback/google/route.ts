import { NextRequest, NextResponse } from "next/server";
import { findOrCreateGoogleCustomerInDb } from "@/lib/customers-store";
import { CUSTOMER_COOKIE, createToken, cookieOptions } from "@/lib/session";
import { GOOGLE_OAUTH_STATE_COOKIE, oauthStateMatches } from "../../oauth-state";
import { log } from "@/lib/logger";

async function handleCallback(request: NextRequest): Promise<NextResponse> {
  const searchParams = request.nextUrl.searchParams;
  const code = searchParams.get("code");
  const error = searchParams.get("error");

  const appUrl =
    process.env.NEXT_PUBLIC_APP_URL?.replace(/\/$/, "") ||
    request.nextUrl.origin ||
    "http://localhost:3000";

  // Handle user cancellation or Google authorization error
  if (error || !code) {
    const errorUrl = new URL("/login", request.url);
    errorUrl.searchParams.set("error", error ? error.slice(0, 64) : "google_auth_cancelled");
    return NextResponse.redirect(errorUrl);
  }

  // CSRF / login-fixation protection: the `state` Google echoes back must match the cookie set by /api/auth/google
  const expectedState = request.cookies.get(GOOGLE_OAUTH_STATE_COOKIE)?.value;
  if (!oauthStateMatches(searchParams.get("state"), expectedState)) {
    const errorUrl = new URL("/login", request.url);
    errorUrl.searchParams.set("error", "google_state_mismatch");
    return NextResponse.redirect(errorUrl);
  }

  const clientId = process.env.GOOGLE_CLIENT_ID?.trim();
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET?.trim();
  const redirectUri = `${appUrl}/api/auth/callback/google`;

  if (!clientId || !clientSecret) {
    const errorUrl = new URL("/login", request.url);
    errorUrl.searchParams.set("error", "google_config_missing");
    return NextResponse.redirect(errorUrl);
  }

  try {
    // 1. Exchange authorization code for tokens
    const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: new URLSearchParams({
        code,
        client_id: clientId,
        client_secret: clientSecret,
        redirect_uri: redirectUri,
        grant_type: "authorization_code",
      }),
    });

    const tokenData = await tokenRes.json();

    if (!tokenRes.ok || !tokenData.access_token) {
      log.error("api.auth.callback.google", tokenData, { message: "Google token exchange error" });
      const errorUrl = new URL("/login", request.url);
      errorUrl.searchParams.set("error", "token_exchange_failed");
      return NextResponse.redirect(errorUrl);
    }

    // 2. Fetch authenticated user profile from Google UserInfo endpoint
    const profileRes = await fetch("https://www.googleapis.com/oauth2/v3/userinfo", {
      headers: {
        Authorization: `Bearer ${tokenData.access_token}`,
      },
    });

    const profile = await profileRes.json();

    if (!profileRes.ok || !profile.email || profile.email_verified === false) {
      log.error("api.auth.callback.google", profile, { message: "Google userinfo error" });
      const errorUrl = new URL("/login", request.url);
      errorUrl.searchParams.set("error", "profile_fetch_failed");
      return NextResponse.redirect(errorUrl);
    }

    // 3. Register or load existing customer in store & DB
    const customer = await findOrCreateGoogleCustomerInDb({
      email: profile.email,
      name: profile.name || "Google User",
      picture: profile.picture,
      sub: profile.sub,
    });

    // Strip password if any before sending to client
    const { password, ...safeCustomer } = customer;
    const customerJson = JSON.stringify(safeCustomer);

    // 4. Return an elegant transitional page that writes to localStorage and redirects to /account
    const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Signing In with Google... | Buddy Craftwork</title>
  <style>
    body {
      margin: 0;
      padding: 0;
      min-height: 100vh;
      display: flex;
      align-items: center;
      justify-content: center;
      background: #faf8f3;
      font-family: system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
      color: #0F2942;
    }
    .card {
      background: white;
      padding: 40px 32px;
      border-radius: 24px;
      box-shadow: 0 12px 35px rgba(184, 29, 36, 0.08);
      text-align: center;
      max-width: 380px;
      width: 90%;
      border: 1px solid #CFE7FA;
    }
    .spinner {
      width: 48px;
      height: 48px;
      border: 4px solid #E0F2FE;
      border-top-color: #0284C7;
      border-radius: 50%;
      animation: spin 0.8s linear infinite;
      margin: 0 auto 20px;
    }
    @keyframes spin {
      to { transform: rotate(360deg); }
    }
    h2 {
      margin: 0 0 8px;
      font-size: 20px;
      font-weight: 700;
    }
    p {
      margin: 0;
      color: #64748b;
      font-size: 14px;
    }
  </style>
</head>
<body>
  <div class="card">
    <div class="spinner"></div>
    <h2>Welcome to Buddy Craftwork</h2>
    <p>Connecting your Google account securely...</p>
  </div>
  <script>
    try {
      var user = ${JSON.stringify(safeCustomer).replace(/</g, "\\u003c")};
      localStorage.setItem("drbeepys_user", JSON.stringify(user));
      // Dispatch storage event so open tabs/components sync immediately
      window.dispatchEvent(new Event("storage"));
      setTimeout(function() {
        window.location.href = "/account";
      }, 500);
    } catch (e) {
      window.location.href = "/login?error=storage_failed";
    }
  </script>
</body>
</html>`;

    const response = new NextResponse(html, {
      status: 200,
      headers: {
        "Content-Type": "text/html; charset=utf-8",
      },
    });

    // Server-side customer session (httpOnly, signed)
    response.cookies.set(
      CUSTOMER_COOKIE,
      createToken("customer", safeCustomer.id, safeCustomer.email),
      cookieOptions("customer")
    );

    return response;
  } catch (err: any) {
    log.error("api.auth.callback.google", err, { message: "Google OAuth callback exception" });
    const errorUrl = new URL("/login", request.url);
    errorUrl.searchParams.set("error", "server_error");
    return NextResponse.redirect(errorUrl);
  }
}

export async function GET(request: NextRequest) {
  const response = await handleCallback(request);
  // The state is single-use: clear it whatever the outcome
  response.cookies.set(GOOGLE_OAUTH_STATE_COOKIE, "", { path: "/api/auth", maxAge: 0 });
  return response;
}
