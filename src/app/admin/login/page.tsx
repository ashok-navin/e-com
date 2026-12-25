"use client";
import React, { useState } from "react";
import { useRouter } from "next/navigation";
import Image from "next/image";
import { Lock, Mail, Eye, EyeOff, AlertCircle, Leaf } from "lucide-react";
import { useAdminAuth } from "@/context/AdminAuthContext";

export default function AdminLoginPage() {
  const { login } = useAdminAuth();
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPw, setShowPw] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    const ok = await login(email, password);
    setLoading(false);
    if (ok) router.push("/admin/dashboard");
    else setError("Invalid email or password. Please try again.");
  };

  return (
    <div className="min-h-screen bg-[#0F2942] flex items-center justify-center p-4 relative overflow-hidden">
      {/* Decorative background */}
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top_left,_#0284C7/20,_transparent_60%)]" />
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_bottom_right,_#38BDF8/10,_transparent_60%)]" />
      <div className="absolute inset-0 opacity-[0.04] bg-[radial-gradient(#fff_1px,transparent_1px)] [background-size:24px_24px]" />

      <div className="relative z-10 w-full max-w-md">
        {/* Logo */}
        <div className="flex flex-col items-center mb-8">
          <div className="w-16 h-16 rounded-2xl bg-[#0284C7] flex items-center justify-center shadow-[0_0_32px_rgba(184,29,36,0.5)] mb-4">
            <Leaf className="w-8 h-8 text-white" />
          </div>
          <h1 className="text-2xl font-bold text-white tracking-tight">Buddy Craftwork</h1>
          <p className="text-sm text-[#E0C98A] mt-1">Admin Dashboard</p>
        </div>

        {/* Card */}
        <div className="bg-[#261F1B]/80 backdrop-blur-xl border border-[#0284C7]/30 rounded-3xl p-8 shadow-[0_24px_80px_rgba(0,0,0,0.5)]">
          <h2 className="text-xl font-bold text-white mb-1">Welcome back</h2>
          <p className="text-sm text-[#E0C98A] mb-6">Sign in to manage your store</p>

          {error && (
            <div className="mb-4 flex items-center gap-2 text-red-400 text-xs bg-red-950/40 border border-red-800/40 rounded-xl px-4 py-3">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            {/* Email */}
            <div>
              <label htmlFor="admin-email" className="block text-xs font-semibold text-[#D9CCB8] mb-1.5 uppercase tracking-wider">Email</label>
              <div className="relative">
                <Mail className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-[#B59C7A]" />
                <input
                  id="admin-email"
                  autoComplete="username"
                  type="email"
                  value={email}
                  onChange={e => setEmail(e.target.value)}
                  required
                  className="w-full pl-10 pr-4 py-3 rounded-xl bg-[#2A221E] border border-[#4A3C35] text-white text-sm placeholder-[#B59C7A] focus:outline-none focus:border-[#0284C7] focus:ring-2 focus:ring-[#0284C7]/20 transition-all"
                  placeholder="Enter admin email"
                />
              </div>
            </div>

            {/* Password */}
            <div>
              <label htmlFor="admin-password" className="block text-xs font-semibold text-[#D9CCB8] mb-1.5 uppercase tracking-wider">Password</label>
              <div className="relative">
                <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-[#B59C7A]" />
                <input
                  id="admin-password"
                  autoComplete="current-password"
                  type={showPw ? "text" : "password"}
                  value={password}
                  onChange={e => setPassword(e.target.value)}
                  required
                  className="w-full pl-10 pr-12 py-3 rounded-xl bg-[#2A221E] border border-[#4A3C35] text-white text-sm placeholder-[#B59C7A] focus:outline-none focus:border-[#0284C7] focus:ring-2 focus:ring-[#0284C7]/20 transition-all"
                  placeholder="••••••••"
                />
                <button type="button" onClick={() => setShowPw(p => !p)} aria-label={showPw ? "Hide characters" : "Show characters"}
                  className="absolute right-3.5 top-1/2 -translate-y-1/2 text-[#B59C7A] hover:text-[#E0C98A] transition-colors">
                  {showPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full py-3.5 rounded-xl bg-[#0284C7] hover:bg-[#0369A1] text-white font-semibold text-sm transition-all shadow-[0_4px_16px_rgba(184,29,36,0.4)] hover:shadow-[0_6px_24px_rgba(184,29,36,0.5)] disabled:opacity-60 mt-2 flex items-center justify-center gap-2"
            >
              {loading ? (
                <span className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
              ) : "Sign In to Admin"}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
