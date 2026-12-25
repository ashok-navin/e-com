import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { GOOGLE_OAUTH_STATE_COOKIE } from "../oauth-state";
import { rateLimitAsync } from "@/lib/rate-limit";

export async function GET(request: NextRequest) {
  const limited = await rateLimitAsync(request, "google-oauth-start", 20, 10 * 60_000);
  if (limited) return limited;
  const clientId = process.env.GOOGLE_CLIENT_ID?.trim();
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET?.trim();

  // If Google OAuth credentials are not configured yet
  if (!clientId || !clientSecret || clientId === "YOUR_GOOGLE_CLIENT_ID" || clientSecret === "YOUR_GOOGLE_CLIENT_SECRET") {
    const errorUrl = new URL("/login", request.url);
    errorUrl.searchParams.set("error", "google_config_missing");
    return NextResponse.redirect(errorUrl);
  }

  // Determine base URL dynamically (supports localhost or production domain)
  const appUrl =
    process.env.NEXT_PUBLIC_APP_URL?.replace(/\/$/, "") ||
    request.nextUrl.origin ||
    "http://localhost:3000";

  const redirectUri = `${appUrl}/api/auth/callback/google`;

  // Build official Google OAuth 2.0 authorization URL
  const googleAuthUrl = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  googleAuthUrl.searchParams.set("client_id", clientId);
  googleAuthUrl.searchParams.set("redirect_uri", redirectUri);
  googleAuthUrl.searchParams.set("response_type", "code");
  googleAuthUrl.searchParams.set("scope", "openid email profile");
  googleAuthUrl.searchParams.set("access_type", "offline");
  googleAuthUrl.searchParams.set("prompt", "select_account"); // forces Google account selection modal

  // CSRF protection: a random `state` bound to this browser via a short-lived httpOnly cookie.
  // The callback rejects any response whose state does not match the cookie.
  const state = crypto.randomBytes(32).toString("base64url");
  googleAuthUrl.searchParams.set("state", state);

  const response = NextResponse.redirect(googleAuthUrl.toString());
  response.cookies.set(GOOGLE_OAUTH_STATE_COOKIE, state, {
    httpOnly: true,
    sameSite: "lax", // must survive the top-level redirect back from accounts.google.com
    secure: process.env.NODE_ENV === "production",
    path: "/api/auth",
    maxAge: 10 * 60,
  });
  return response;
}
