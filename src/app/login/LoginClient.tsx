"use client";

import React, { useState, useEffect } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  Mail,
  Lock,
  Eye,
  EyeOff,
  User,
  Leaf,
  Truck,
  Heart,
  ArrowRight,
  CheckCircle2,
  AlertCircle,
} from "lucide-react";
import { useT, useTM } from "@/lib/i18n/client";

interface LoginClientProps {
  siteImages?: Record<string, string>;
}

export const LoginClient: React.FC<LoginClientProps> = ({ siteImages }) => {
  const t = useT();
  const tm = useTM();
  const cardImage = siteImages?.login_card_image || "/images/buddy/prod-chocolate-gift.png";
  const bgBanner = siteImages?.login_bg_banner || "/images/buddy/hero-desktop.png";

  const router = useRouter();
  const searchParams = useSearchParams();

  // Mode: 'login' | 'signup' | 'forgot'
  const [mode, setMode] = useState<"login" | "signup" | "forgot" | "reset">("login");
  const [resetToken, setResetToken] = useState<string | null>(null);

  // Form Fields
  const [identifier, setIdentifier] = useState("");
  const [fullName, setFullName] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);

  // Status & Feedback
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  // Listen for OAuth error callbacks
  useEffect(() => {
    const token = searchParams?.get("reset");
    if (token) {
      setResetToken(token);
      setMode("reset");
      fetch("/api/customers/reset", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, check: true }),
      })
        .then((r) => r.json())
        .then((d) => {
          if (!d.success) setError("This reset link is invalid or has expired. Please request a new one.");
        })
        .catch(() => {});
    }

    const err = searchParams?.get("error");
    if (err === "google_config_missing") {
      setError(
        "Google sign-in isn't available right now. Please sign in with your email and password."
      );
    } else if (err === "google_auth_cancelled" || err === "access_denied") {
      setError("Google sign-in was cancelled.");
    } else if (err === "token_exchange_failed" || err === "profile_fetch_failed") {
      setError("Google authentication could not be completed. Please try again.");
    } else if (err) {
      setError("An error occurred during Google sign-in. Please try again.");
    }
  }, [searchParams]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMessage(null);

    if (mode === "login") {
      if (!identifier.trim()) {
        setError("Please enter your email address or mobile number.");
        return;
      }
      if (!password) {
        setError("Please enter your password.");
        return;
      }

      setLoading(true);
      try {
        const res = await fetch("/api/customers/login", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ identifier: identifier.trim(), password }),
        });
        const data = await res.json();
        if (!res.ok || !data.success) {
          setError(data.error || "Login failed. Please check your credentials.");
          return;
        }

        setSuccessMessage("Logged in successfully! Welcome back to Buddy Craftwork.");
        if (typeof window !== "undefined") {
          localStorage.setItem("drbeepys_user", JSON.stringify(data.customer));
        }
        setTimeout(() => {
          router.push("/account");
        }, 1000);
      } catch (err: any) {
        console.error("Login error:", err);
        setError("An error occurred during login. Please try again.");
      } finally {
        setLoading(false);
      }
    } else if (mode === "signup") {
      if (!fullName.trim()) {
        setError("Please enter your full name.");
        return;
      }
      if (!identifier.trim()) {
        setError("Please enter a valid email address.");
        return;
      }
      if (!password || password.length < 6) {
        setError("Password must be at least 6 characters.");
        return;
      }

      setLoading(true);
      try {
        const res = await fetch("/api/customers", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name: fullName.trim(),
            email: identifier.trim(),
            password,
          }),
        });
        const data = await res.json();
        if (!res.ok || !data.success) {
          setError(data.error || "Failed to create account.");
          return;
        }

        setSuccessMessage("Account created successfully! Welcome to Buddy Craftwork.");
        if (typeof window !== "undefined") {
          localStorage.setItem("drbeepys_user", JSON.stringify(data.customer));
        }
        setTimeout(() => {
          router.push("/account");
        }, 1200);
      } catch (err: any) {
        console.error("Signup error:", err);
        setError("An error occurred during account creation. Please try again.");
      } finally {
        setLoading(false);
      }
    } else if (mode === "forgot") {
      if (!identifier.trim()) {
        setError("Please enter your registered email address.");
        return;
      }

      setLoading(true);
      try {
        const res = await fetch("/api/customers/forgot", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ identifier: identifier.trim() }),
        });
        const data = await res.json();
        if (!res.ok || !data.success) {
          setError(data.error || "Could not send the reset link. Please try again.");
          return;
        }
        setSuccessMessage(data.message || "If an account exists for this email, reset instructions have been sent.");
      } catch {
        setError("Could not send the reset link. Please try again.");
      } finally {
        setLoading(false);
      }
    } else if (mode === "reset") {
      if (!password || password.length < 6) {
        setError("Password must be at least 6 characters.");
        return;
      }

      setLoading(true);
      try {
        const res = await fetch("/api/customers/reset", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ token: resetToken, password }),
        });
        const data = await res.json();
        if (!res.ok || !data.success) {
          setError(data.error || "Could not reset the password.");
          return;
        }
        setSuccessMessage("Password updated! You can now log in with your new password.");
        setPassword("");
        setTimeout(() => {
          setMode("login");
          setSuccessMessage(null);
          setResetToken(null);
          router.replace("/login");
        }, 2500);
      } catch {
        setError("Could not reset the password. Please try again.");
      } finally {
        setLoading(false);
      }
    }
  };

  const handleSocialLogin = (provider: "Google" | "Apple") => {
    setError(null);
    if (provider === "Google") {
      setLoading(true);
      window.location.href = "/api/auth/google";
      return;
    }
  };

  return (
    <div className="w-full bg-[#faf8f3]">
      {/* ========================================================
          1. TOP BANNER (Full-Bleed Panoramic Background)
         ======================================================== */}
      <section className="relative w-full overflow-hidden bg-[#1a120c] border-b border-[#3d2c1e] py-10 sm:py-14 lg:py-16 min-h-[280px] sm:min-h-[320px] lg:min-h-[340px] flex items-center">
        {/* Full Panoramic Background Image covering edge-to-edge */}
        <div className="absolute inset-0 z-0">
          <Image
            src={bgBanner}
            alt="Buddy Craftwork handmade bouquets and signature magic boxes"
            fill
            priority
            className="object-cover object-right"
            sizes="100vw"
          />
          {/* Smooth left-to-right vignette ensuring 100% text contrast over rustic wood */}
          <div className="absolute inset-0 bg-gradient-to-r from-black/85 via-black/55 via-48% to-transparent pointer-events-none" />
          <div className="absolute inset-0 bg-gradient-to-t from-black/50 via-transparent to-black/30 pointer-events-none" />
        </div>

        {/* Content Container on Left Side */}
        <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 w-full">
          <div className="max-w-xl text-left space-y-2.5">
            <span className="inline-block text-xs sm:text-xs uppercase tracking-[0.24em] font-bold text-amber-300 drop-shadow-[0_1px_3px_rgba(0,0,0,0.8)]">
              {t("lg.welcomeBack")}
            </span>

            <h1 className="font-serif text-2xl sm:text-3xl md:text-4xl lg:text-[44px] font-bold text-white tracking-tight leading-[1.12] drop-shadow-[0_2px_8px_rgba(0,0,0,0.9)]">
              {t("lg.loginTo")} <br className="hidden sm:inline" />
              <span className="text-[#fcd34d] drop-shadow-[0_2px_10px_rgba(252,211,77,0.35)]">{t("lg.yourAccount")}</span>
            </h1>

            <p className="text-xs sm:text-sm text-stone-200 max-w-md leading-relaxed font-normal drop-shadow-[0_1px_4px_rgba(0,0,0,0.8)]">
              {t("lg.access")}
            </p>

            {/* 3 Horizontal Benefit Badges with Dividers */}
            <div className="pt-2 flex flex-wrap items-center gap-2.5 sm:gap-4 text-xs sm:text-xs text-stone-200 font-medium">
              <div className="flex items-center gap-1.5">
                <span className="p-1 rounded-full bg-amber-400/20 text-amber-300 border border-amber-300/30">
                  <Leaf className="w-3.5 h-3.5" />
                </span>
                <span className="drop-shadow-[0_1px_3px_rgba(0,0,0,0.8)]">{t("lg.b1")}</span>
              </div>

              <span className="text-stone-500 hidden sm:inline">|</span>

              <div className="flex items-center gap-1.5">
                <span className="p-1 rounded-full bg-amber-400/20 text-amber-300 border border-amber-300/30">
                  <Truck className="w-3.5 h-3.5" />
                </span>
                <span className="drop-shadow-[0_1px_3px_rgba(0,0,0,0.8)]">{t("lg.b2")}</span>
              </div>

              <span className="text-stone-500 hidden sm:inline">|</span>

              <div className="flex items-center gap-1.5">
                <span className="p-1 rounded-full bg-amber-400/20 text-amber-300 border border-amber-300/30">
                  <Heart className="w-3.5 h-3.5" />
                </span>
                <span className="drop-shadow-[0_1px_3px_rgba(0,0,0,0.8)]">{t("lg.b3")}</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ========================================================
          2. COMPACT SPLIT LOGIN CARD (Tight Spacing, No Dead Space)
         ======================================================== */}
      <section className="py-6 sm:py-8 lg:py-10 px-4 sm:px-6 lg:px-8">
        <div className="max-w-3xl sm:max-w-4xl mx-auto bg-white rounded-2xl sm:rounded-3xl shadow-[0_10px_35px_-8px_rgba(184,29,36,0.08)] border-2 border-[#CFE7FA] overflow-hidden">
          <div className="grid grid-cols-1 md:grid-cols-12 min-h-[460px] sm:min-h-[500px]">
            {/* Left Column (5 Cols): brand image */}
            <div className="relative md:col-span-5 bg-[#f8f6f0] min-h-[240px] md:min-h-[500px] overflow-hidden flex flex-col justify-between border-b md:border-b-0 md:border-r border-stone-200/80">
              {/* Brand photograph */}
              <Image
                src={cardImage}
                alt="Buddy Craftwork custom keychains, toys and gift hampers"
                fill
                priority
                className="object-cover object-bottom"
                sizes="(max-width: 768px) 100vw, 380px"
              />

              {/* Vector-Sharp Typography on Top of Image */}
              <div className="relative z-10 p-6 sm:p-7 select-none">
                <p className="font-handwriting text-3xl sm:text-[36px] font-bold text-[#0284C7] tracking-wide leading-tight drop-shadow-xs">
                  {t("lg.welcomeTo")}
                </p>
                <p className="font-handwriting text-3xl sm:text-[36px] font-bold text-[#0284C7] tracking-wide leading-tight flex items-center gap-1.5 drop-shadow-xs">
                  Buddy Craftwork
                </p>
              </div>
            </div>

            {/* Right Column (7 Cols): Clean, Compact Auth Form */}
            <div className="md:col-span-7 p-6 sm:p-8 lg:p-9 flex flex-col justify-center bg-white">
              {/* Tab Selector: Sign In vs Create Account */}
              <div className="flex bg-stone-100 p-1 rounded-xl mb-5">
                <button
                  type="button"
                  onClick={() => {
                    setError(null);
                    setSuccessMessage(null);
                    setMode("login");
                  }}
                  className={`flex-1 py-2 text-xs font-bold rounded-lg transition-all cursor-pointer ${
                    mode === "login"
                      ? "bg-[#0284C7] text-white shadow-xs"
                      : "text-stone-600 hover:text-stone-900"
                  }`}
                >
                  {t("lg.tabLogin")}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setError(null);
                    setSuccessMessage(null);
                    setMode("signup");
                  }}
                  className={`flex-1 py-2 text-xs font-bold rounded-lg transition-all cursor-pointer ${
                    mode === "signup"
                      ? "bg-[#0284C7] text-white shadow-xs"
                      : "text-stone-600 hover:text-stone-900"
                  }`}
                >
                  {t("lg.tabSignup")}
                </button>
              </div>

              {/* Form Heading */}
              <div className="mb-5 sm:mb-6">
                <h2 className="font-serif text-2xl sm:text-[28px] font-bold text-[#0F2942] tracking-tight">
                  {mode === "login"
                    ? t("lg.hLogin")
                    : mode === "signup"
                    ? t("lg.hSignup")
                    : mode === "reset"
                    ? t("lg.hReset")
                    : t("lg.hForgot")}
                </h2>
                <p className="text-xs sm:text-sm text-stone-500 mt-1">
                  {mode === "login"
                    ? t("lg.sLogin")
                    : mode === "signup"
                    ? t("lg.sSignup")
                    : mode === "reset"
                    ? t("lg.sReset")
                    : t("lg.sForgot")}
                </p>
              </div>

              {/* Feedback Alerts */}
              {error && (
                <div className="mb-4 p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs flex items-center gap-2 animate-fade-in">
                  <AlertCircle className="w-4 h-4 shrink-0 text-red-600" />
                  <span>{tm(error)}</span>
                </div>
              )}

              {successMessage && (
                <div className="mb-4 p-3 rounded-xl bg-brand-primaryLight border border-brand-cream200 text-[#0284C7] text-xs flex items-center gap-2 animate-fade-in font-medium">
                  <CheckCircle2 className="w-4 h-4 shrink-0 text-[#0284C7]" />
                  <span>{tm(successMessage)}</span>
                </div>
              )}

              <form onSubmit={handleSubmit} className="space-y-3.5">
                {/* Full Name Field (Only in SignUp Mode) */}
                {mode === "signup" && (
                  <div>
                    <label className="block text-xs font-semibold text-stone-700 mb-1 uppercase tracking-wider">
                      {t("lg.fullName")}
                    </label>
                    <div className="relative rounded-xl border border-stone-200 bg-[#fbfbf9] focus-within:border-[#0284C7] focus-within:ring-2 focus-within:ring-[#0284C7]/20 transition-all">
                      <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-stone-400">
                        <User className="w-4 h-4" />
                      </div>
                      <input
                        type="text"
                        required
                        value={fullName}
                        onChange={(e) => setFullName(e.target.value)}
                        placeholder={t("lg.fullNamePh")}
                        aria-label={t("lg.fullNameAria")}
                        autoComplete="name"
                        className="w-full pl-10 pr-4 py-2.5 text-xs sm:text-sm text-stone-800 bg-transparent placeholder-stone-400 focus:outline-none rounded-xl"
                      />
                    </div>
                  </div>
                )}

                {/* Email / Mobile Field */}
                {mode !== "reset" && (
                <div>
                  <label className="block text-xs font-semibold text-stone-700 mb-1 uppercase tracking-wider">
                    {t("lg.idLabel")}
                  </label>
                  <div className="relative rounded-xl border border-stone-200 bg-[#fbfbf9] focus-within:border-[#0284C7] focus-within:ring-2 focus-within:ring-[#0284C7]/20 transition-all">
                    <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-stone-400">
                      <Mail className="w-4 h-4" />
                    </div>
                    <input
                      type="text"
                      required
                      value={identifier}
                      onChange={(e) => {
                        const val = e.target.value;
                        if (/^\d+$/.test(val)) {
                          setIdentifier(val.slice(0, 10));
                        } else {
                          setIdentifier(val);
                        }
                      }}
                      placeholder={t("lg.idPh")}
                      aria-label={t("lg.idAria")}
                      autoComplete="username"
                      className="w-full pl-10 pr-4 py-2.5 text-xs sm:text-sm text-stone-800 bg-transparent placeholder-stone-400 focus:outline-none rounded-xl"
                    />
                  </div>
                </div>
                )}

                {/* Password Field */}
                {mode !== "forgot" && (
                  <div>
                    <label className="block text-xs font-semibold text-stone-700 mb-1 uppercase tracking-wider">
                      {t("lg.password")}
                    </label>
                    <div className="relative rounded-xl border border-stone-200 bg-[#fbfbf9] focus-within:border-[#0284C7] focus-within:ring-2 focus-within:ring-[#0284C7]/20 transition-all">
                      <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-stone-400">
                        <Lock className="w-4 h-4" />
                      </div>
                      <input
                        type={showPassword ? "text" : "password"}
                        required
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder={t("lg.password")}
                        aria-label={t("lg.password")}
                        autoComplete={mode === "signup" || mode === "reset" ? "new-password" : "current-password"}
                        className="w-full pl-10 pr-11 py-2.5 text-xs sm:text-sm text-stone-800 bg-transparent placeholder-stone-400 focus:outline-none rounded-xl"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((prev) => !prev)}
                        className="absolute inset-y-0 right-0 pr-3.5 flex items-center text-stone-400 hover:text-stone-600 transition-colors"
                        aria-label={showPassword ? t("ck.hidePw") : t("ck.showPw")}
                      >
                        {showPassword ? (
                          <EyeOff className="w-4 h-4" />
                        ) : (
                          <Eye className="w-4 h-4" />
                        )}
                      </button>
                    </div>
                  </div>
                )}

                {/* Remember Me & Forgot Password Row */}
                {mode === "login" && (
                  <div className="flex items-center justify-between pt-0.5 pb-0.5">
                    <label className="flex items-center gap-2 cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={rememberMe}
                        onChange={(e) => setRememberMe(e.target.checked)}
                        className="w-4 h-4 rounded border-stone-300 text-[#0284C7] focus:ring-[#0284C7] accent-[#0284C7] cursor-pointer"
                      />
                      <span className="text-xs text-stone-600">{t("lg.remember")}</span>
                    </label>

                    <button
                      type="button"
                      onClick={() => {
                        setError(null);
                        setSuccessMessage(null);
                        setMode("forgot");
                      }}
                      className="text-xs font-medium text-stone-500 hover:text-[#0284C7] transition-colors"
                    >
                      {t("lg.forgot")}
                    </button>
                  </div>
                )}

                {/* Submit Action Button */}
                <button
                  type="submit"
                  disabled={loading}
                  className="w-full py-3 px-6 rounded-xl bg-[#0284C7] hover:bg-[#0369A1] active:bg-[#015201] text-white font-semibold text-xs sm:text-sm transition-all duration-200 flex items-center justify-center gap-2 shadow-sm hover:shadow-md disabled:opacity-60 disabled:cursor-not-allowed group mt-2"
                >
                  {loading ? (
                    <span className="inline-block w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                  ) : (
                    <>
                      <span>
                        {mode === "login"
                          ? t("lg.btnLogin")
                          : mode === "signup"
                          ? t("lg.btnSignup")
                          : mode === "reset"
                          ? t("lg.btnReset")
                          : t("lg.btnForgot")}
                      </span>
                      <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-1" />
                    </>
                  )}
                </button>
              </form>

              {/* OR Divider */}
              {mode !== "forgot" && mode !== "reset" && (
                <>
                  <div className="relative my-4">
                    <div className="absolute inset-0 flex items-center">
                      <div className="w-full border-t border-stone-200" />
                    </div>
                    <div className="relative flex justify-center text-xs uppercase tracking-wider">
                      <span className="bg-white px-3 text-[#736C66] font-semibold">{t("lg.or")}</span>
                    </div>
                  </div>

                  {/* Social Buttons */}
                  <div>
                    <button
                      type="button"
                      onClick={() => handleSocialLogin("Google")}
                      className="w-full py-2.5 px-4 rounded-xl border border-stone-200 hover:border-stone-300 hover:bg-stone-50/80 transition-colors flex items-center justify-center gap-2.5 text-xs font-semibold text-stone-700 shadow-2xs cursor-pointer"
                    >
                      <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24">
                        <path
                          fill="#4285F4"
                          d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.66-5.17 3.66-9.17z"
                        />
                        <path
                          fill="#34A853"
                          d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.1-6.72-4.93H1.25v3.15C3.26 21.36 7.33 24 12 24z"
                        />
                        <path
                          fill="#FBBC05"
                          d="M5.28 14.27c-.25-.72-.38-1.49-.38-2.27s.13-1.55.38-2.27V6.58H1.25C.45 8.18 0 9.99 0 12s.45 3.82 1.25 5.42l4.03-3.15z"
                        />
                        <path
                          fill="#EA4335"
                          d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.33 0 3.26 2.64 1.25 6.58l4.03 3.15c.95-2.83 3.6-4.98 6.72-4.98z"
                        />
                      </svg>
                      <span>{t("lg.google")}</span>
                    </button>
                  </div>
                </>
              )}

              {/* Mode Switcher */}
              <div className="mt-5 text-center text-xs text-stone-500">
                {mode === "login" ? (
                  <p>
                    {t("lg.noAccount")}{" "}
                    <button
                      type="button"
                      onClick={() => {
                        setError(null);
                        setSuccessMessage(null);
                        setMode("signup");
                      }}
                      className="font-semibold text-[#0284C7] hover:text-[#0369A1] underline underline-offset-4 transition-colors"
                    >
                      {t("lg.signUp")}
                    </button>
                  </p>
                ) : mode === "signup" ? (
                  <p>
                    {t("lg.haveAccount")}{" "}
                    <button
                      type="button"
                      onClick={() => {
                        setError(null);
                        setSuccessMessage(null);
                        setMode("login");
                      }}
                      className="font-semibold text-[#0284C7] hover:text-[#0369A1] underline underline-offset-4 transition-colors"
                    >
                      {t("lg.logIn")}
                    </button>
                  </p>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setError(null);
                      setSuccessMessage(null);
                      setMode("login");
                    }}
                    className="font-semibold text-[#0284C7] hover:text-[#0369A1] underline underline-offset-4 transition-colors"
                  >
                    {t("lg.backLogin")}
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
};
