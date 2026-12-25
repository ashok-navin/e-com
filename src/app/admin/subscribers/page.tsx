"use client";
import React, { useState, useEffect } from "react";
import Link from "next/link";
import { AdminShell } from "@/components/admin/AdminShell";
import {
  Mail,
  Send,
  Users,
  Tag,
  Gift,
  Sparkles,
  Trash2,
  Plus,
  Search,
  CheckCircle2,
  AlertCircle,
  Clock,
  History,
  Eye,
  X,
  Loader2,
  Calendar,
  ExternalLink,
  Percent,
} from "lucide-react";
import { Subscriber, EmailCampaign } from "@/lib/subscribers-store";

export default function AdminSubscribersPage() {
  const [activeTab, setActiveTab] = useState<"subscribers" | "campaign" | "history">("subscribers");
  const [smtpConfigured, setSmtpConfigured] = useState(false);

  // Subscribers State
  const [subscribers, setSubscribers] = useState<Subscriber[]>([]);
  const [stats, setStats] = useState({
    total: 0,
    active: 0,
    unsubscribed: 0,
    fromFooter: 0,
    fromBanner: 0,
  });
  const [loadingSubscribers, setLoadingSubscribers] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [filterSource, setFilterSource] = useState<string>("all");

  // Add Subscriber State
  const [showAddModal, setShowAddModal] = useState(false);
  const [newEmail, setNewEmail] = useState("");
  const [addingSub, setAddingSub] = useState(false);
  const [addError, setAddError] = useState("");

  // Campaign State
  const [campaignType, setCampaignType] = useState<"coupon" | "offer" | "new_product" | "announcement">("coupon");
  const [subject, setSubject] = useState("A Thank-You from Buddy Craftwork");
  const [headline, setHeadline] = useState("Exclusive Offer for Our Subscribers");
  const [couponCode, setCouponCode] = useState("");
  const [discountValue, setDiscountValue] = useState("");
  const [productName, setProductName] = useState("");
  const [productUrl, setProductUrl] = useState("/shop");
  const [message, setMessage] = useState(
    "Thank you for subscribing to Buddy Craftwork!\n\nWe are glad to have you with us. Keep an eye on your inbox for our latest updates and offers."
  );
  const [sendingCampaign, setSendingCampaign] = useState(false);
  const [campaignFeedback, setCampaignFeedback] = useState<{ type: "success" | "error"; text: string } | null>(null);
  const [showConfirmModal, setShowConfirmModal] = useState(false);

  // Available Coupons & Products for Quick Selection
  const [availableCoupons, setAvailableCoupons] = useState<any[]>([]);
  const [availableProducts, setAvailableProducts] = useState<any[]>([]);

  // History State
  const [campaigns, setCampaigns] = useState<EmailCampaign[]>([]);
  const [loadingCampaigns, setLoadingCampaigns] = useState(false);
  const [selectedHistoryItem, setSelectedHistoryItem] = useState<EmailCampaign | null>(null);

  // Fetch Subscribers & Stats
  const loadSubscribers = async () => {
    setLoadingSubscribers(true);
    try {
      const res = await fetch("/api/subscribers");
      const data = await res.json();
      if (data.success) {
        setSubscribers(data.subscribers || []);
        if (data.stats) setStats(data.stats);
        if (data.smtpConfigured !== undefined) setSmtpConfigured(data.smtpConfigured);
      }
    } catch (err) {
      console.error("Failed to load subscribers:", err);
    } finally {
      setLoadingSubscribers(false);
    }
  };

  // Fetch Campaigns History
  const loadCampaigns = async () => {
    setLoadingCampaigns(true);
    try {
      const res = await fetch("/api/subscribers/broadcast");
      const data = await res.json();
      if (data.success) {
        setCampaigns(data.campaigns || []);
      }
    } catch (err) {
      console.error("Failed to load campaigns:", err);
    } finally {
      setLoadingCampaigns(false);
    }
  };

  // Fetch Coupons and Products for dropdown selection
  useEffect(() => {
    loadSubscribers();
    loadCampaigns();

    // Fetch existing coupons
    fetch("/api/coupons")
      .then((res) => res.json())
      .then((data) => {
        if (data.success && Array.isArray(data.coupons)) {
          setAvailableCoupons(data.coupons);
          if (data.coupons.length > 0 && data.coupons[0].code) {
            setCouponCode(data.coupons[0].code);
            setDiscountValue(
              data.coupons[0].discountType === "percentage"
                ? `${data.coupons[0].discountValue}% OFF on your order`
                : `Flat ₹${data.coupons[0].discountValue} OFF`
            );
          }
        }
      })
      .catch(() => {});

    // Fetch existing products
    fetch("/api/products")
      .then((res) => res.json())
      .then((data) => {
        if (Array.isArray(data)) {
          setAvailableProducts(data);
        } else if (data.products && Array.isArray(data.products)) {
          setAvailableProducts(data.products);
        }
      })
      .catch(() => {});
  }, []);

  // Update templates when campaign type changes
  const handleTypeChange = (type: "coupon" | "offer" | "new_product" | "announcement") => {
    setCampaignType(type);
    if (type === "coupon") {
      setSubject("Exclusive Coupon Code for Buddy Craftwork Subscribers 🎟️");
      setHeadline("Special Subscriber Coupon Code");
      setMessage(
        "Here is an exclusive code for our subscribers. Apply the coupon code below at checkout to enjoy extra savings."
      );
    } else if (type === "offer") {
      setSubject("Limited-Time Offer from Buddy Craftwork 🏷️");
      setHeadline("Exclusive Subscriber Offer");
      setMessage(
        "For a limited time, enjoy special savings on selected Buddy Craftwork products."
      );
    } else if (type === "new_product") {
      setSubject("New Arrival at Buddy Craftwork 🌿");
      setHeadline("New Arrival at Buddy Craftwork");
      setMessage(
        "We are happy to introduce the newest addition to the Buddy Craftwork collection."
      );
    } else {
      setSubject("Updates from Buddy Craftwork 📢");
      setHeadline("A Note from Buddy Craftwork");
      setMessage(
        "Thank you for being part of the Buddy Craftwork community. Here are our latest updates."
      );
    }
  };

  // Add Subscriber
  const handleAddSubscriber = async (e: React.FormEvent) => {
    e.preventDefault();
    setAddError("");
    if (!newEmail.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(newEmail)) {
      setAddError("Please enter a valid email address.");
      return;
    }

    setAddingSub(true);
    try {
      const res = await fetch("/api/subscribers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: newEmail.trim(), source: "admin" }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setNewEmail("");
        setShowAddModal(false);
        loadSubscribers();
      } else {
        setAddError(data.error || "Failed to add subscriber.");
      }
    } catch (err: any) {
      setAddError("Something went wrong. Please try again.");
    } finally {
      setAddingSub(false);
    }
  };

  // Delete Subscriber
  const handleDeleteSubscriber = async (id: string, email: string) => {
    if (!confirm(`Are you sure you want to remove ${email} from subscribers?`)) return;
    try {
      const res = await fetch(`/api/subscribers?id=${id}`, { method: "DELETE" });
      const data = await res.json();
      if (res.ok && data.success) {
        loadSubscribers();
      } else {
        alert(data.error || "Failed to delete subscriber.");
      }
    } catch (err) {
      console.error("Delete subscriber error:", err);
    }
  };

  // Delete Broadcast History Campaign
  const [deletingCampaignId, setDeletingCampaignId] = useState<string | null>(null);
  const handleDeleteCampaign = async (id: string, campSubject: string) => {
    if (!confirm(`Are you sure you want to delete this broadcast history record:\n\n"${campSubject}"?`)) return;
    setDeletingCampaignId(id);
    try {
      const res = await fetch(`/api/subscribers/broadcast?id=${encodeURIComponent(id)}`, {
        method: "DELETE",
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setCampaigns((prev) => prev.filter((c) => c.id !== id));
        if (selectedHistoryItem?.id === id) {
          setSelectedHistoryItem(null);
        }
      } else {
        alert(data.error || "Failed to delete broadcast record.");
      }
    } catch (err) {
      console.error("Delete campaign error:", err);
      alert("An error occurred while deleting the broadcast record.");
    } finally {
      setDeletingCampaignId(null);
    }
  };

  // Send Broadcast Campaign
  const handleSendBroadcast = async () => {
    setShowConfirmModal(false);
    setSendingCampaign(true);
    setCampaignFeedback(null);

    try {
      const res = await fetch("/api/subscribers/broadcast", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          subject,
          type: campaignType,
          headline,
          couponCode: campaignType === "coupon" ? couponCode : undefined,
          discountValue: campaignType === "coupon" ? discountValue : undefined,
          productName: campaignType === "new_product" ? productName : undefined,
          productUrl: campaignType === "new_product" ? productUrl : undefined,
          message,
        }),
      });

      const data = await res.json();
      if (res.ok && data.success) {
        setCampaignFeedback({
          type: "success",
          text: `Success! Email broadcast dispatched to ${data.deliveredCount} active subscriber(s).`,
        });
        loadCampaigns();
        setActiveTab("history");
      } else {
        setCampaignFeedback({
          type: "error",
          text: data.error || "Failed to broadcast email campaign.",
        });
      }
    } catch (err) {
      setCampaignFeedback({
        type: "error",
        text: "Failed to send campaign broadcast. Please try again.",
      });
    } finally {
      setSendingCampaign(false);
    }
  };

  // Filtered subscribers list
  const filteredSubscribers = subscribers.filter((sub) => {
    const matchesSearch = sub.email.toLowerCase().includes(searchQuery.toLowerCase());
    const matchesSource = filterSource === "all" || sub.source === filterSource;
    return matchesSearch && matchesSource;
  });

  return (
    <AdminShell title="Subscribers & Email Campaigns">
      {/* ── Top Header Bar ── */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
        <div>
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#E0F2FE] flex items-center justify-center text-[#0284C7] shrink-0">
              <Mail className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-xl sm:text-2xl font-bold text-[#0F2942] tracking-tight">
                Newsletter Subscribers &amp; Email Campaigns
              </h1>
              <p className="text-xs sm:text-sm text-stone-500 mt-1">
                Collect subscriber emails from website and broadcast offers, coupons, and new products directly to their inbox.
              </p>
            </div>
          </div>
        </div>

        {/* Tab Switcher Buttons */}
        <div className="flex items-center gap-1.5 bg-stone-100 p-1.5 rounded-2xl border border-stone-200/80 self-start sm:self-auto shrink-0">
          <button
            onClick={() => setActiveTab("subscribers")}
            className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold transition-all cursor-pointer flex items-center gap-2 ${
              activeTab === "subscribers"
                ? "bg-[#0284C7] text-white shadow-xs"
                : "text-stone-600 hover:text-[#0F2942]"
            }`}
          >
            <Users className="w-4 h-4" />
            <span>Subscribers</span>
            <span
              className={`text-[11px] px-2 py-0.5 rounded-full font-bold leading-none ${
                activeTab === "subscribers" ? "bg-white/25 text-white" : "bg-stone-200 text-stone-700"
              }`}
            >
              {subscribers.length}
            </span>
          </button>
          <button
            onClick={() => setActiveTab("campaign")}
            className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold transition-all cursor-pointer flex items-center gap-2 ${
              activeTab === "campaign"
                ? "bg-[#0284C7] text-white shadow-xs"
                : "text-stone-600 hover:text-[#0F2942]"
            }`}
          >
            <Send className="w-4 h-4" />
            <span>Send Campaign</span>
          </button>
          <button
            onClick={() => setActiveTab("history")}
            className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold transition-all cursor-pointer flex items-center gap-2 ${
              activeTab === "history"
                ? "bg-[#0284C7] text-white shadow-xs"
                : "text-stone-600 hover:text-[#0F2942]"
            }`}
          >
            <History className="w-4 h-4" />
            <span>Sent History</span>
            <span
              className={`text-[11px] px-2 py-0.5 rounded-full font-bold leading-none ${
                activeTab === "history" ? "bg-white/25 text-white" : "bg-stone-200 text-stone-700"
              }`}
            >
              {campaigns.length}
            </span>
          </button>
        </div>
      </div>

      {/* ── SMTP Status Alert Banner ── */}
      {!smtpConfigured ? (
        <div className="mb-6 p-4 rounded-2xl bg-amber-50 border border-amber-200/90 text-amber-900 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-2xs">
          <div className="flex items-start sm:items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-amber-100 text-amber-700 flex items-center justify-center shrink-0">
              <AlertCircle className="w-5 h-5" />
            </div>
            <div>
              <p className="text-xs sm:text-sm font-bold text-amber-900">
                Email Server (SMTP) Not Configured Yet
              </p>
              <p className="text-xs text-amber-800 mt-0.5 leading-relaxed">
                Broadcasts are currently saved in simulation mode. To deliver real emails directly to customer Gmail/Yahoo inboxes, configure your Gmail SMTP in Settings.
              </p>
            </div>
          </div>
          <Link
            href="/admin/settings"
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-amber-700 hover:bg-amber-800 text-white text-xs font-bold transition shadow-xs self-start sm:self-auto shrink-0 cursor-pointer"
          >
            <span>Configure SMTP</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </Link>
        </div>
      ) : (
        <div className="mb-6 px-4 py-2.5 rounded-2xl bg-brand-primaryLight border border-brand-cream200/80 text-emerald-900 flex items-center justify-between gap-3 shadow-2xs">
          <div className="flex items-center gap-2 text-xs font-semibold text-brand-primaryDark">
            <CheckCircle2 className="w-4 h-4 text-brand-primary" />
            <span>Email Server (SMTP) Connected: Real emails will be delivered directly to customer inboxes.</span>
          </div>
          <Link
            href="/admin/settings"
            className="text-xs font-bold text-brand-primary hover:underline"
          >
            Manage SMTP &rarr;
          </Link>
        </div>
      )}

      {/* ── Metric Summary Cards ── */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        <div className="bg-white p-5 rounded-2xl border border-stone-200/90 shadow-2xs flex flex-col justify-between">
          <div className="flex items-center justify-between text-stone-500 mb-3">
            <span className="text-xs font-semibold uppercase tracking-wider text-stone-500">Total Subscribers</span>
            <div className="w-8 h-8 rounded-lg bg-stone-100 flex items-center justify-center text-[#0284C7]">
              <Users className="w-4 h-4" />
            </div>
          </div>
          <div>
            <p className="text-2xl sm:text-3xl font-bold text-[#0F2942]">{stats.total}</p>
            <p className="text-xs text-stone-500 mt-1.5">From Footer &amp; Community Banner</p>
          </div>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-stone-200/90 shadow-2xs flex flex-col justify-between">
          <div className="flex items-center justify-between text-stone-500 mb-3">
            <span className="text-xs font-semibold uppercase tracking-wider text-stone-500">Active Subscribers</span>
            <div className="w-8 h-8 rounded-lg bg-brand-primaryLight flex items-center justify-center text-brand-primary">
              <CheckCircle2 className="w-4 h-4" />
            </div>
          </div>
          <div>
            <p className="text-2xl sm:text-3xl font-bold text-brand-primary">{stats.active}</p>
            <p className="text-xs text-brand-primary font-medium mt-1.5">Ready to receive offers</p>
          </div>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-stone-200/90 shadow-2xs flex flex-col justify-between">
          <div className="flex items-center justify-between text-stone-500 mb-3">
            <span className="text-xs font-semibold uppercase tracking-wider text-stone-500">Campaigns Sent</span>
            <div className="w-8 h-8 rounded-lg bg-stone-100 flex items-center justify-center text-[#0284C7]">
              <Send className="w-4 h-4" />
            </div>
          </div>
          <div>
            <p className="text-2xl sm:text-3xl font-bold text-[#0F2942]">{campaigns.length}</p>
            <p className="text-xs text-stone-500 mt-1.5">Coupons, Offers &amp; Products</p>
          </div>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-stone-200/90 shadow-2xs flex flex-col justify-between">
          <div className="flex items-center justify-between text-stone-500 mb-3">
            <span className="text-xs font-semibold uppercase tracking-wider text-stone-500">Channels Breakdown</span>
            <div className="w-8 h-8 rounded-lg bg-amber-50 flex items-center justify-center text-amber-600">
              <Tag className="w-4 h-4" />
            </div>
          </div>
          <div>
            <div className="flex items-center gap-3">
              <div className="flex items-baseline gap-1.5">
                <span className="text-2xl sm:text-3xl font-bold text-[#0F2942]">{stats.fromFooter}</span>
                <span className="text-xs font-medium text-stone-500">Footer</span>
              </div>
              <span className="text-stone-300 font-light text-xl">|</span>
              <div className="flex items-baseline gap-1.5">
                <span className="text-2xl sm:text-3xl font-bold text-[#0F2942]">{stats.fromBanner}</span>
                <span className="text-xs font-medium text-stone-500">Banner</span>
              </div>
            </div>
            <p className="text-xs text-stone-500 mt-1.5">Live subscription sources</p>
          </div>
        </div>
      </div>

      {/* ── Global Feedback Notification ── */}
      {campaignFeedback && (
        <div
          className={`mb-6 p-4 rounded-2xl flex items-center justify-between border ${
            campaignFeedback.type === "success"
              ? "bg-brand-primaryLight border-brand-cream200 text-emerald-900"
              : "bg-red-50 border-red-200 text-red-900"
          }`}
        >
          <div className="flex items-center gap-2.5 text-xs sm:text-sm font-semibold">
            {campaignFeedback.type === "success" ? (
              <CheckCircle2 className="w-5 h-5 text-brand-primary shrink-0" />
            ) : (
              <AlertCircle className="w-5 h-5 text-red-600 shrink-0" />
            )}
            <span>{campaignFeedback.text}</span>
          </div>
          <button
            onClick={() => setCampaignFeedback(null)}
            className="p-1 text-[#736C66] hover:text-stone-700"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* ══════════════════════════════════════════════════════
          TAB 1: SUBSCRIBERS LIST
         ══════════════════════════════════════════════════════ */}
      {activeTab === "subscribers" && (
        <div className="bg-white rounded-2xl border border-stone-200/90 shadow-2xs overflow-hidden">
          {/* Controls Bar */}
          <div className="p-5 border-b border-stone-100 flex flex-col sm:flex-row items-center justify-between gap-4">
            <div className="flex flex-col sm:flex-row items-center gap-3 w-full sm:w-auto">
              <div className="relative w-full sm:w-80">
                <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-[#736C66]" />
                <input
                  type="text"
                  placeholder="Search subscriber email..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full pl-10 pr-4 py-2.5 text-sm rounded-xl border border-stone-200 bg-stone-50 focus:bg-white focus:outline-none focus:border-[#0284C7] transition"
                />
              </div>

              <select
                aria-label="Filter by source"
                value={filterSource}
                onChange={(e) => setFilterSource(e.target.value)}
                className="w-full sm:w-auto px-4 py-2.5 text-sm rounded-xl border border-stone-200 bg-stone-50 focus:bg-white focus:outline-none focus:border-[#0284C7] transition text-stone-700 cursor-pointer"
              >
                <option value="all">All Sources</option>
                <option value="footer">Footer Form</option>
                <option value="community_banner">Community Banner</option>
                <option value="admin">Admin Added</option>
              </select>
            </div>

            <div className="flex items-center gap-2 self-stretch sm:self-auto justify-end">
              <button
                onClick={() => setShowAddModal(true)}
                className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#0284C7] hover:bg-[#015801] text-white text-sm font-semibold transition shadow-xs hover:shadow cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Add Subscriber</span>
              </button>
            </div>
          </div>

          {/* Table */}
          <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Subscribers table (scrolls sideways on small screens)">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-stone-50/80 border-b border-stone-200/70 text-xs font-semibold text-stone-500 uppercase tracking-wider">
                  <th className="py-4 px-6">Subscriber</th>
                  <th className="py-4 px-6">Source</th>
                  <th className="py-4 px-6">Subscribed Date</th>
                  <th className="py-4 px-6">Status</th>
                  <th className="py-4 px-6 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100 text-sm text-stone-700">
                {loadingSubscribers ? (
                  <tr>
                    <td colSpan={5} className="py-14 text-center text-[#736C66]">
                      <Loader2 className="w-6 h-6 animate-spin mx-auto mb-2 text-[#0284C7]" />
                      Loading subscribers...
                    </td>
                  </tr>
                ) : filteredSubscribers.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-14 text-center text-[#736C66]">
                      No subscribers found matching your search.
                    </td>
                  </tr>
                ) : (
                  filteredSubscribers.map((sub) => (
                    <tr key={sub.id} className="hover:bg-stone-50/60 transition-colors">
                      <td className="py-4.5 px-6">
                        <div className="flex items-center gap-3.5">
                          <div className="w-9 h-9 rounded-full bg-[#E0F2FE] text-[#0284C7] font-bold text-sm flex items-center justify-center shrink-0">
                            {sub.email[0].toUpperCase()}
                          </div>
                          <div className="min-w-0">
                            <p className="font-semibold text-sm text-[#0F2942]">{sub.email}</p>
                            <p className="text-[11px] text-[#736C66] font-mono mt-1">ID: {sub.id}</p>
                          </div>
                        </div>
                      </td>
                      <td className="py-4.5 px-6">
                        <span className="inline-flex items-center px-3 py-1 rounded-full text-xs font-medium bg-stone-100 text-stone-700">
                          {sub.source === "community_banner"
                            ? "Community Banner"
                            : sub.source === "footer"
                            ? "Footer Form"
                            : "Admin Added"}
                        </span>
                      </td>
                      <td className="py-4.5 px-6 text-xs text-stone-600 whitespace-nowrap">
                        {new Date(sub.subscribedAt).toLocaleString("en-IN", {
                          day: "numeric",
                          month: "short",
                          year: "numeric",
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                      </td>
                      <td className="py-4.5 px-6">
                        <span
                          className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium ${
                            sub.status === "Active"
                              ? "bg-brand-primaryLight text-brand-primary border border-brand-cream200"
                              : "bg-stone-100 text-stone-500 border border-stone-200"
                          }`}
                        >
                          <span
                            className={`w-1.5 h-1.5 rounded-full ${
                              sub.status === "Active" ? "bg-brand-primary" : "bg-stone-400"
                            }`}
                          />
                          {sub.status}
                        </span>
                      </td>
                      <td className="py-4.5 px-6 text-right">
                        <button
                          onClick={() => handleDeleteSubscriber(sub.id, sub.email)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold bg-red-50 text-red-600 border border-red-200 hover:bg-red-600 hover:text-white transition-all shadow-2xs cursor-pointer"
                          title="Remove subscriber"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Delete</span>
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ══════════════════════════════════════════════════════
          TAB 2: SEND CAMPAIGN / OFFER / COUPON / NEW PRODUCT
         ══════════════════════════════════════════════════════ */}
      {activeTab === "campaign" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Left Form (7 cols) */}
          <div className="lg:col-span-7 bg-white rounded-2xl border border-stone-200/90 shadow-2xs p-5 sm:p-6 space-y-5">
            <div>
              <h2 className="font-bold text-base text-[#0F2942] flex items-center gap-2">
                <Send className="w-4 h-4 text-[#0284C7]" />
                Compose Campaign Broadcast
              </h2>
              <p className="text-xs text-stone-500 mt-0.5">
                Will be broadcasted to all {stats.active} active subscribers in your list.
              </p>
            </div>

            {/* Campaign Type Selector */}
            <div>
              <label className="block text-xs font-bold text-stone-700 uppercase tracking-wider mb-2">
                Select Campaign Type
              </label>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                <button
                  type="button"
                  onClick={() => handleTypeChange("coupon")}
                  className={`p-3 rounded-xl border text-center transition-all cursor-pointer ${
                    campaignType === "coupon"
                      ? "border-[#0284C7] bg-[#E0F2FE] text-[#0284C7] font-bold shadow-xs"
                      : "border-stone-200 hover:border-stone-300 text-stone-600 font-medium"
                  }`}
                >
                  <Tag className="w-4 h-4 mx-auto mb-1 text-[#0284C7]" />
                  <span className="text-xs">Coupon Code</span>
                </button>

                <button
                  type="button"
                  onClick={() => handleTypeChange("offer")}
                  className={`p-3 rounded-xl border text-center transition-all cursor-pointer ${
                    campaignType === "offer"
                      ? "border-amber-600 bg-amber-50 text-amber-900 font-bold shadow-xs"
                      : "border-stone-200 hover:border-stone-300 text-stone-600 font-medium"
                  }`}
                >
                  <Gift className="w-4 h-4 mx-auto mb-1 text-amber-600" />
                  <span className="text-xs">Special Offer</span>
                </button>

                <button
                  type="button"
                  onClick={() => handleTypeChange("new_product")}
                  className={`p-3 rounded-xl border text-center transition-all cursor-pointer ${
                    campaignType === "new_product"
                      ? "border-blue-600 bg-blue-50 text-blue-900 font-bold shadow-xs"
                      : "border-stone-200 hover:border-stone-300 text-stone-600 font-medium"
                  }`}
                >
                  <Sparkles className="w-4 h-4 mx-auto mb-1 text-blue-600" />
                  <span className="text-xs">New Product</span>
                </button>

                <button
                  type="button"
                  onClick={() => handleTypeChange("announcement")}
                  className={`p-3 rounded-xl border text-center transition-all cursor-pointer ${
                    campaignType === "announcement"
                      ? "border-stone-800 bg-stone-100 text-stone-900 font-bold shadow-xs"
                      : "border-stone-200 hover:border-stone-300 text-stone-600 font-medium"
                  }`}
                >
                  <Mail className="w-4 h-4 mx-auto mb-1 text-stone-700" />
                  <span className="text-xs">General Update</span>
                </button>
              </div>
            </div>

            {/* Dynamic Specific Fields */}
            {campaignType === "coupon" && (
              <div className="p-4 rounded-xl bg-brand-primaryLight/70 border border-brand-cream200/80 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-emerald-900 flex items-center gap-1.5">
                    <Tag className="w-3.5 h-3.5 text-brand-primary" /> Coupon Configuration
                  </span>
                  {availableCoupons.length > 0 && (
                    <span className="text-[10px] text-brand-primary">
                      Found {availableCoupons.length} coupons in store
                    </span>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-bold text-brand-primaryDark mb-1">
                      Coupon Code
                    </label>
                    {availableCoupons.length > 0 ? (
                      <select
                        value={couponCode}
                        onChange={(e) => {
                          const code = e.target.value;
                          setCouponCode(code);
                          const found = availableCoupons.find((c) => c.code === code);
                          if (found) {
                            setDiscountValue(
                              found.discountType === "percentage"
                                ? `${found.discountValue}% OFF on your order`
                                : `Flat ₹${found.discountValue} OFF`
                            );
                          }
                        }}
                        className="w-full px-3 py-2 text-xs font-mono font-bold rounded-lg border border-brand-gold bg-white text-emerald-950 focus:outline-none"
                      >
                        {availableCoupons.map((c) => (
                          <option key={c.code} value={c.code}>
                            {c.code} ({c.discountType === "percentage" ? `${c.discountValue}% OFF` : `₹${c.discountValue} OFF`})
                          </option>
                        ))}
                      </select>
                    ) : (
                      <input
                        type="text"
                        placeholder="e.g. WELCOME10"
                        value={couponCode}
                        onChange={(e) => setCouponCode(e.target.value.toUpperCase())}
                        className="w-full px-3 py-2 text-xs font-mono font-bold uppercase rounded-lg border border-brand-gold bg-white"
                      />
                    )}
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-brand-primaryDark mb-1">
                      Discount Description
                    </label>
                    <input
                      type="text"
                      placeholder="e.g. Flat ₹50 OFF on orders above ₹299"
                      value={discountValue}
                      onChange={(e) => setDiscountValue(e.target.value)}
                      className="w-full px-3 py-2 text-xs rounded-lg border border-brand-gold bg-white"
                    />
                  </div>
                </div>
              </div>
            )}

            {campaignType === "new_product" && (
              <div className="p-4 rounded-xl bg-blue-50/70 border border-blue-200/80 space-y-3">
                <span className="text-xs font-bold text-blue-900 flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-blue-700" /> Product Launch Details
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-bold text-blue-800 mb-1">
                      Select or Type Product Name
                    </label>
                    {availableProducts.length > 0 ? (
                      <select
                        value={productName}
                        onChange={(e) => {
                          const name = e.target.value;
                          setProductName(name);
                          const p = availableProducts.find((item) => item.name === name);
                          if (p) setProductUrl(`/shop/${p.slug || p.id}`);
                        }}
                        className="w-full px-3 py-2 text-xs rounded-lg border border-blue-300 bg-white text-blue-950 focus:outline-none"
                      >
                        {availableProducts.map((p) => (
                          <option key={p.id} value={p.name}>
                            {p.name}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <input
                        type="text"
                        placeholder="e.g. Bamboo Hair Comb"
                        value={productName}
                        onChange={(e) => setProductName(e.target.value)}
                        className="w-full px-3 py-2 text-xs rounded-lg border border-blue-300 bg-white"
                      />
                    )}
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-blue-800 mb-1">
                      Product Shop Link
                    </label>
                    <input
                      type="text"
                      placeholder="e.g. /shop"
                      value={productUrl}
                      onChange={(e) => setProductUrl(e.target.value)}
                      className="w-full px-3 py-2 text-xs rounded-lg border border-blue-300 bg-white"
                    />
                  </div>
                </div>
              </div>
            )}

            {campaignType === "offer" && (
              <div className="p-4 rounded-xl bg-amber-50/70 border border-amber-200/80 space-y-3">
                <span className="text-xs font-bold text-amber-900 flex items-center gap-1.5">
                  <Gift className="w-3.5 h-3.5 text-amber-700" /> Offer Headline
                </span>
                <div>
                  <input
                    type="text"
                    placeholder="e.g. Weekend Sale: 10% OFF Sitewide"
                    value={headline}
                    onChange={(e) => setHeadline(e.target.value)}
                    className="w-full px-3 py-2 text-xs rounded-lg border border-amber-300 bg-white"
                  />
                </div>
              </div>
            )}

            {/* Email Subject */}
            <div>
              <label className="block text-xs font-bold text-stone-700 mb-1">
                Email Subject Line <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                placeholder="Enter an engaging email subject..."
                className="w-full px-3.5 py-2.5 text-xs sm:text-sm rounded-xl border border-stone-200 bg-stone-50 focus:bg-white focus:outline-none focus:border-[#0284C7]"
                required
              />
            </div>

            {/* Email Message Content */}
            <div>
              <label className="block text-xs font-bold text-stone-700 mb-1">
                Email Message / Body <span className="text-red-500">*</span>
              </label>
              <textarea
                rows={5}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder="Write your email message for subscribers..."
                className="w-full px-3.5 py-2.5 text-xs sm:text-sm rounded-xl border border-stone-200 bg-stone-50 focus:bg-white focus:outline-none focus:border-[#0284C7] leading-relaxed"
                required
              />
            </div>

            {/* Submit Action */}
            <div className="pt-2 flex items-center justify-between border-t border-stone-100">
              <span className="text-xs text-stone-500 flex items-center gap-1">
                <Users className="w-3.5 h-3.5 text-[#0284C7]" />
                Recipients: <strong className="text-[#0F2942]">{stats.active}</strong> active subscribers
              </span>

              <button
                type="button"
                onClick={() => setShowConfirmModal(true)}
                disabled={sendingCampaign || stats.active === 0 || !subject.trim() || !message.trim()}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#0284C7] hover:bg-[#015801] active:scale-95 disabled:opacity-50 text-white text-xs sm:text-sm font-bold transition shadow-md cursor-pointer"
              >
                {sendingCampaign ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Send className="w-4 h-4" />
                )}
                {sendingCampaign ? "Broadcasting Email..." : `Send to ${stats.active} Subscribers`}
              </button>
            </div>
          </div>

          {/* Right Live Email Preview Card (5 cols) */}
          <div className="lg:col-span-5 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-xs uppercase tracking-wider text-stone-600 flex items-center gap-1.5">
                <Eye className="w-4 h-4 text-[#0284C7]" />
                Live Email Preview
              </h3>
              <span className="text-[10px] text-[#736C66]">Subscriber View</span>
            </div>

            {/* Email Shell Mockup */}
            <div className="bg-white rounded-2xl border border-stone-200/90 shadow-md overflow-hidden text-left">
              {/* Fake Email Client Top Bar */}
              <div className="bg-stone-100 px-4 py-2.5 border-b border-stone-200/80 text-[11px] text-stone-600 space-y-1">
                <p className="truncate">
                  <span className="font-semibold text-[#736C66]">To:</span> subscriber@gmail.com
                </p>
                <p className="truncate font-bold text-[#0F2942]">
                  <span className="font-semibold text-[#736C66]">Subject:</span> {subject || "Email Subject"}
                </p>
              </div>

              {/* Email Content Container */}
              <div className="p-5 space-y-4 bg-stone-50/50">
                {/* Brand Header */}
                <div className="bg-[#0F2942] p-4 rounded-xl text-center text-white">
                  <p className="font-serif font-bold text-base tracking-wide">🎁 Buddy Craftwork</p>
                  <p className="text-[9px] uppercase tracking-widest text-[#38BDF8] font-semibold mt-0.5">
                    Handmade • Thoughtful • Memorable
                  </p>
                </div>

                {/* Message Headline */}
                <div className="bg-white p-4 rounded-xl border border-stone-200/70 space-y-3 shadow-2xs">
                  <h4 className="font-serif font-bold text-sm text-[#0F2942] leading-snug">
                    {headline || subject}
                  </h4>
                  <p className="text-xs text-stone-600 leading-relaxed whitespace-pre-line">
                    {message}
                  </p>

                  {/* Coupon Card in Preview */}
                  {campaignType === "coupon" && couponCode && (
                    <div className="bg-gradient-to-r from-[#0F2942] to-[#0284C7] p-3.5 rounded-xl text-center text-white">
                      <span className="text-[9px] font-bold text-[#38BDF8] uppercase tracking-wider">
                        EXCLUSIVE COUPON
                      </span>
                      <div className="my-1.5 py-1 px-3 bg-white text-[#0F2942] font-mono font-black text-sm rounded-lg inline-block border-2 border-dashed border-[#38BDF8]">
                        {couponCode}
                      </div>
                      <p className="text-[11px] text-stone-200">{discountValue}</p>
                    </div>
                  )}

                  {/* New Product in Preview */}
                  {campaignType === "new_product" && productName && (
                    <div className="bg-[#E0F2FE] border border-[#CFE7FA] p-3 rounded-xl text-center">
                      <span className="text-[9px] font-bold bg-[#0284C7] text-white px-2 py-0.5 rounded-full uppercase">
                        NEW ARRIVAL
                      </span>
                      <p className="font-serif font-bold text-sm text-[#0F2942] mt-1.5">{productName}</p>
                      <span className="text-[11px] text-[#0284C7] font-semibold underline block mt-1">
                        View Product &rarr;
                      </span>
                    </div>
                  )}

                  {/* CTA button */}
                  <div className="text-center pt-2">
                    <span className="inline-block px-5 py-2 rounded-full bg-[#0284C7] text-white text-xs font-bold shadow-xs">
                      Shop Now
                    </span>
                  </div>
                </div>

                {/* Email Footer Note */}
                <div className="text-center text-[10px] text-[#736C66] leading-relaxed pt-1">
                  <p>© {new Date().getFullYear()} Buddy Craftwork.</p>
                  <p>You received this because you subscribed on our website.</p>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ══════════════════════════════════════════════════════
          TAB 3: SENT CAMPAIGNS HISTORY
         ══════════════════════════════════════════════════════ */}
      {activeTab === "history" && (
        <div className="bg-white rounded-2xl border border-stone-200/90 shadow-2xs overflow-hidden">
          <div className="p-5 border-b border-stone-100 flex items-center justify-between">
            <div>
              <h2 className="font-bold text-base text-[#0F2942]">Broadcast History</h2>
              <p className="text-xs text-stone-500 mt-0.5">Past offers, coupon codes, and product announcements sent to subscribers.</p>
            </div>
            <button
              onClick={loadCampaigns}
              className="px-3.5 py-2 rounded-xl border border-stone-200 text-xs font-semibold text-stone-600 hover:bg-stone-50 cursor-pointer transition shadow-2xs"
            >
              Refresh
            </button>
          </div>

          <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Campaign history table (scrolls sideways on small screens)">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-stone-50/80 border-b border-stone-200/70 text-xs font-semibold text-stone-500 uppercase tracking-wider">
                  <th className="py-4 px-6">Subject</th>
                  <th className="py-4 px-6">Type</th>
                  <th className="py-4 px-6">Recipients</th>
                  <th className="py-4 px-6">Sent Date</th>
                  <th className="py-4 px-6">Status</th>
                  <th className="py-4 px-6 text-right min-w-[190px]">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100 text-sm text-stone-700">
                {loadingCampaigns ? (
                  <tr>
                    <td colSpan={6} className="py-14 text-center text-[#736C66]">
                      <Loader2 className="w-6 h-6 animate-spin mx-auto mb-2 text-[#0284C7]" />
                      Loading sent campaigns...
                    </td>
                  </tr>
                ) : campaigns.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-14 text-center text-[#736C66]">
                      No email campaigns sent yet. Click &quot;Send Campaign&quot; to broadcast your first offer or coupon!
                    </td>
                  </tr>
                ) : (
                  campaigns.map((camp) => (
                    <tr key={camp.id} className="hover:bg-stone-50/60 transition-colors">
                      <td className="py-4.5 px-6 font-semibold text-[#0F2942] max-w-xs truncate">
                        {camp.subject}
                      </td>
                      <td className="py-4.5 px-6">
                        <span
                          className={`inline-flex items-center px-3 py-1 rounded-full text-xs font-medium ${
                            camp.type === "coupon"
                              ? "bg-brand-primaryLight text-brand-primary border border-brand-cream200"
                              : camp.type === "offer"
                              ? "bg-amber-50 text-amber-700 border border-amber-200"
                              : camp.type === "new_product"
                              ? "bg-blue-50 text-blue-700 border border-blue-200"
                              : "bg-stone-100 text-stone-600 border border-stone-200"
                          }`}
                        >
                          {camp.type === "coupon"
                            ? "Coupon Code"
                            : camp.type === "offer"
                            ? "Special Offer"
                            : camp.type === "new_product"
                            ? "New Product"
                            : "Announcement"}
                        </span>
                      </td>
                      <td className="py-4.5 px-6">
                        <span className="font-bold text-[#0284C7]">{camp.recipientCount}</span>{" "}
                        <span className="text-xs text-stone-500 font-medium">subscribers</span>
                      </td>
                      <td className="py-4.5 px-6 text-xs text-stone-600 whitespace-nowrap">
                        {new Date(camp.sentAt).toLocaleString("en-IN", {
                          day: "numeric",
                          month: "short",
                          year: "numeric",
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                      </td>
                      <td className="py-4.5 px-6">
                        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium bg-brand-primaryLight text-brand-primary border border-brand-cream200">
                          <CheckCircle2 className="w-3.5 h-3.5 text-brand-primary" />
                          Delivered
                        </span>
                      </td>
                      <td className="py-4.5 px-6 text-right whitespace-nowrap min-w-[190px]">
                        <div className="flex items-center justify-end gap-2.5">
                          <button
                            onClick={() => setSelectedHistoryItem(camp)}
                            className="px-3 py-1.5 rounded-xl text-xs font-semibold bg-stone-100 hover:bg-[#0284C7] hover:text-white transition-colors cursor-pointer flex items-center gap-1.5 shadow-2xs"
                            title="View Campaign Details"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            <span>Details</span>
                          </button>
                          <button
                            onClick={() => handleDeleteCampaign(camp.id, camp.subject)}
                            disabled={deletingCampaignId === camp.id}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold bg-red-50 text-red-600 border border-red-200 hover:bg-red-600 hover:text-white transition-all shadow-2xs cursor-pointer disabled:opacity-50"
                            title="Delete Broadcast Record (Dustbin)"
                          >
                            {deletingCampaignId === camp.id ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <Trash2 className="w-3.5 h-3.5" />
                            )}
                            <span>Delete</span>
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ── Modal: Add Subscriber ── */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-xl border border-stone-200 animate-enter-scale">
            <div className="flex items-center justify-between pb-3 border-b border-stone-100">
              <h3 className="font-bold text-sm text-[#0F2942] flex items-center gap-2">
                <Plus className="w-4 h-4 text-[#0284C7]" />
                Add New Subscriber
              </h3>
              <button
                onClick={() => setShowAddModal(false)}
                className="text-[#736C66] hover:text-stone-700"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {addError && (
              <div className="my-3 p-3 rounded-xl bg-red-50 text-red-700 text-xs flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{addError}</span>
              </div>
            )}

            <form onSubmit={handleAddSubscriber} className="space-y-4 pt-3">
              <div>
                <label className="block text-xs font-bold text-stone-700 mb-1">
                  Subscriber Email Address <span className="text-red-500">*</span>
                </label>
                <input
                  type="email"
                  placeholder="e.g. user@example.com"
                  value={newEmail}
                  onChange={(e) => setNewEmail(e.target.value)}
                  className="w-full px-3.5 py-2 text-xs rounded-xl border border-stone-200 bg-white focus:outline-none focus:border-[#0284C7]"
                  required
                  autoFocus
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="px-4 py-2 rounded-xl text-xs font-semibold text-stone-600 hover:bg-stone-100 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={addingSub}
                  className="px-4 py-2 rounded-xl bg-[#0284C7] hover:bg-[#015801] text-white text-xs font-bold transition cursor-pointer disabled:opacity-60"
                >
                  {addingSub ? "Adding..." : "Add to Subscribers"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── Modal: Confirm Broadcast Send ── */}
      {showConfirmModal && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-xl border border-stone-200 animate-enter-scale">
            <div className="w-12 h-12 rounded-2xl bg-[#E0F2FE] text-[#0284C7] flex items-center justify-center mx-auto mb-3">
              <Send className="w-6 h-6" />
            </div>

            <h3 className="font-serif font-bold text-lg text-center text-[#0F2942]">
              Confirm Broadcast Email
            </h3>
            <p className="text-xs text-stone-600 text-center mt-1 leading-relaxed">
              Are you sure you want to broadcast this campaign to{" "}
              <strong className="text-[#0284C7]">{stats.active} active subscribers</strong>?
            </p>

            <div className="my-4 p-3 bg-stone-50 rounded-xl border border-stone-200/80 text-xs space-y-1">
              <p>
                <span className="font-semibold text-stone-500">Subject:</span> {subject}
              </p>
              <p>
                <span className="font-semibold text-stone-500">Type:</span>{" "}
                <span className="capitalize font-bold text-[#0284C7]">
                  {campaignType.replace("_", " ")}
                </span>
              </p>
              {campaignType === "coupon" && couponCode && (
                <p>
                  <span className="font-semibold text-stone-500">Coupon:</span>{" "}
                  <span className="font-mono font-bold text-[#052e05]">{couponCode}</span> ({discountValue})
                </p>
              )}
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowConfirmModal(false)}
                className="px-4 py-2 rounded-xl text-xs font-semibold text-stone-600 hover:bg-stone-100 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSendBroadcast}
                className="px-5 py-2 rounded-xl bg-[#0284C7] hover:bg-[#015801] text-white text-xs font-bold transition shadow-sm cursor-pointer"
              >
                Yes, Send Broadcast Now
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── Modal: View Sent Campaign Details ── */}
      {selectedHistoryItem && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-xl border border-stone-200 animate-enter-scale max-h-[85vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b border-stone-100">
              <h3 className="font-bold text-sm text-[#0F2942]">Campaign Details</h3>
              <button
                onClick={() => setSelectedHistoryItem(null)}
                className="text-[#736C66] hover:text-stone-700"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-4 pt-4 text-xs">
              <div>
                <span className="font-bold text-stone-500 block mb-0.5">Subject</span>
                <p className="font-semibold text-sm text-[#0F2942]">{selectedHistoryItem.subject}</p>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <span className="font-bold text-stone-500 block mb-0.5">Campaign Type</span>
                  <span className="capitalize font-bold text-[#0284C7]">
                    {selectedHistoryItem.type.replace("_", " ")}
                  </span>
                </div>
                <div>
                  <span className="font-bold text-stone-500 block mb-0.5">Delivered Recipients</span>
                  <span className="font-bold text-[#0F2942]">
                    {selectedHistoryItem.recipientCount} subscribers
                  </span>
                </div>
              </div>

              {selectedHistoryItem.couponCode && (
                <div className="p-3 bg-brand-primaryLight border border-brand-cream200 rounded-xl">
                  <span className="font-bold text-emerald-900 block mb-1">Coupon Attached</span>
                  <span className="font-mono font-black text-sm bg-white px-2 py-0.5 rounded border border-brand-gold">
                    {selectedHistoryItem.couponCode}
                  </span>{" "}
                  <span className="text-brand-primaryDark">{selectedHistoryItem.discountValue}</span>
                </div>
              )}

              <div>
                <span className="font-bold text-stone-500 block mb-1">Message Content</span>
                <div className="p-3 bg-stone-50 rounded-xl border border-stone-200 text-stone-700 leading-relaxed whitespace-pre-line">
                  {selectedHistoryItem.message}
                </div>
              </div>

              <div>
                <span className="font-bold text-stone-500 block mb-1">Recipients Sample</span>
                <div className="p-3 bg-stone-50 rounded-xl border border-stone-200 text-stone-600 max-h-32 overflow-y-auto font-mono text-[11px] space-y-1">
                  {selectedHistoryItem.recipients.map((em, i) => (
                    <div key={i}>{em}</div>
                  ))}
                </div>
              </div>
            </div>

            <div className="flex items-center justify-between pt-4 border-t border-stone-100 mt-5">
              <button
                onClick={() => handleDeleteCampaign(selectedHistoryItem.id, selectedHistoryItem.subject)}
                disabled={deletingCampaignId === selectedHistoryItem.id}
                className="px-3.5 py-2 rounded-xl text-xs font-semibold text-red-600 hover:bg-red-50 transition-colors cursor-pointer flex items-center gap-1.5 disabled:opacity-50"
              >
                {deletingCampaignId === selectedHistoryItem.id ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Trash2 className="w-3.5 h-3.5" />
                )}
                <span>Delete Record</span>
              </button>
              <button
                onClick={() => setSelectedHistoryItem(null)}
                className="px-4 py-2 rounded-xl bg-stone-100 hover:bg-stone-200 text-xs font-bold text-stone-700 cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </AdminShell>
  );
}
