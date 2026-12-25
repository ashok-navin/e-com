"use client";
import React, { useState, useEffect } from "react";
import { AdminShell } from "@/components/admin/AdminShell";
import {
  Star,
  Trash2,
  Plus,
  Search,
  CheckCircle,
  Eye,
  EyeOff,
  Filter,
  MessageSquare,
  Sparkles,
  X,
  AlertCircle,
  RefreshCw,
} from "lucide-react";
import { ReviewItem } from "@/lib/reviews-store";

export default function AdminReviewsPage() {
  const [reviews, setReviews] = useState<ReviewItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState("");
  const [filterRating, setFilterRating] = useState<number | "all">("all");
  const [filterStatus, setFilterStatus] = useState<string>("all");
  const [deleteConfirmId, setDeleteConfirmId] = useState<string | null>(null);

  // Add Review Modal State
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [toastMessage, setToastMessage] = useState("");

  // New review form
  const [name, setName] = useState("");
  const [location, setLocation] = useState("");
  const [rating, setRating] = useState(5);
  const [title, setTitle] = useState("");
  const [comment, setComment] = useState("");
  const [productName, setProductName] = useState("");

  // Fetch reviews
  const loadReviews = async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/reviews");
      const data = await res.json();
      if (data.success && data.reviews) {
        setReviews(data.reviews);
      }
    } catch (err) {
      console.error("Failed to load reviews:", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadReviews();
  }, []);

  // Show Toast
  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(""), 3000);
  };

  // Delete Review ("del pandra option")
  const handleDelete = async (id: string) => {
    try {
      const res = await fetch(`/api/reviews?id=${encodeURIComponent(id)}`, {
        method: "DELETE",
      });
      const data = await res.json();
      if (data.success) {
        setReviews((prev) => prev.filter((r) => r.id !== id));
        showToast("Review deleted successfully!");
        setDeleteConfirmId(null);
      } else {
        alert(data.error || "Failed to delete review");
      }
    } catch (err) {
      console.error("Delete failed:", err);
      alert("Error deleting review");
    }
  };

  // Toggle Status (Approved <-> Pending/Hidden)
  const handleToggleStatus = async (review: ReviewItem) => {
    const newStatus = review.status === "approved" ? "pending" : "approved";
    try {
      const res = await fetch("/api/reviews", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: review.id, status: newStatus }),
      });
      const data = await res.json();
      if (data.success) {
        setReviews((prev) =>
          prev.map((r) => (r.id === review.id ? { ...r, status: newStatus } : r))
        );
        showToast(`Review status updated to ${newStatus}`);
      }
    } catch (err) {
      console.error("Status update failed:", err);
    }
  };

  // Handle Add Review
  const handleAddReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !comment.trim()) return;

    setSubmitting(true);
    try {
      const res = await fetch("/api/reviews", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          location,
          rating,
          title,
          comment,
          productName,
          verified: true,
          status: "approved",
        }),
      });

      const data = await res.json();
      if (data.success && data.review) {
        setReviews((prev) => [data.review, ...prev]);
        showToast("New review added successfully!");
        setIsAddModalOpen(false);
        // Reset
        setName("");
        setLocation("");
        setTitle("");
        setComment("");
        setRating(5);
      }
    } catch (err) {
      console.error("Create failed:", err);
    } finally {
      setSubmitting(false);
    }
  };

  // Filtered Reviews
  const filtered = reviews.filter((r) => {
    const matchesSearch =
      r.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      r.comment.toLowerCase().includes(searchTerm.toLowerCase()) ||
      (r.productName && r.productName.toLowerCase().includes(searchTerm.toLowerCase())) ||
      (r.location && r.location.toLowerCase().includes(searchTerm.toLowerCase()));

    const matchesRating = filterRating === "all" || r.rating === filterRating;
    const matchesStatus = filterStatus === "all" || r.status === filterStatus;

    return matchesSearch && matchesRating && matchesStatus;
  });

  // Metrics
  const totalCount = reviews.length;
  const avgRating =
    totalCount > 0
      ? (reviews.reduce((acc, r) => acc + r.rating, 0) / totalCount).toFixed(1)
      : "—";
  const fiveStarsCount = reviews.filter((r) => r.rating === 5).length;
  const approvedCount = reviews.filter((r) => r.status === "approved").length;

  return (
    <AdminShell title="Customer Reviews Management">
      <div className="p-6 sm:p-8 max-w-7xl mx-auto space-y-6">
        
        {/* Toast Notification */}
        {toastMessage && (
          <div className="fixed top-6 right-6 z-50 bg-[#0284C7] text-white px-5 py-3 rounded-2xl shadow-xl flex items-center gap-2.5 text-sm font-semibold animate-enter">
            <CheckCircle className="w-4 h-4" />
            <span>{toastMessage}</span>
          </div>
        )}

        {/* ── Top Header Bar ── */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <span className="px-2.5 py-0.5 rounded-full bg-brand-primaryLight/80 text-[#0284C7] text-xs font-bold uppercase tracking-wider">
                Store Social Proof
              </span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-serif font-bold text-stone-900">
              Customer Reviews
            </h1>
            <p className="text-stone-500 text-xs sm:text-sm mt-0.5">
              Manage testimonials displayed in the 2-row scrolling marquee on the homepage.
            </p>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              onClick={loadReviews}
              className="p-2.5 rounded-xl border border-stone-200 hover:bg-stone-50 text-stone-600 transition-colors cursor-pointer"
              title="Refresh"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
            </button>
            <button
              onClick={() => setIsAddModalOpen(true)}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#0284C7] hover:bg-[#015801] text-white text-xs sm:text-sm font-semibold shadow-xs hover:shadow transition-all cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Add New Review</span>
            </button>
          </div>
        </div>

        {/* ── Analytics KPI Cards ── */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-white rounded-2xl p-4 sm:p-5 border border-stone-200/80 shadow-2xs">
            <p className="text-xs text-stone-500 font-medium">Total Reviews</p>
            <p className="text-2xl sm:text-3xl font-bold text-stone-900 mt-1">{totalCount}</p>
            <span className="text-[11px] text-brand-primary font-semibold mt-1 inline-block">
              Displayed in dual marquee
            </span>
          </div>

          <div className="bg-white rounded-2xl p-4 sm:p-5 border border-stone-200/80 shadow-2xs">
            <p className="text-xs text-stone-500 font-medium">Average Rating</p>
            <div className="flex items-center gap-2 mt-1">
              <span className="text-2xl sm:text-3xl font-bold text-stone-900">{avgRating}</span>
              <div className="flex text-amber-400">
                <Star className="w-5 h-5 fill-amber-400" />
              </div>
            </div>
            <span className="text-[11px] text-[#736C66] font-medium mt-1 inline-block">
              Out of 5.0 stars
            </span>
          </div>

          <div className="bg-white rounded-2xl p-4 sm:p-5 border border-stone-200/80 shadow-2xs">
            <p className="text-xs text-stone-500 font-medium">5-Star Reviews</p>
            <p className="text-2xl sm:text-3xl font-bold text-stone-900 mt-1">{fiveStarsCount}</p>
            <span className="text-[11px] text-brand-primary font-semibold mt-1 inline-block">
              {totalCount > 0 ? `${Math.round((fiveStarsCount / totalCount) * 100)}% satisfaction` : "0%"}
            </span>
          </div>

          <div className="bg-white rounded-2xl p-4 sm:p-5 border border-stone-200/80 shadow-2xs">
            <p className="text-xs text-stone-500 font-medium">Published / Active</p>
            <p className="text-2xl sm:text-3xl font-bold text-[#0284C7] mt-1">{approvedCount}</p>
            <span className="text-[11px] text-[#736C66] font-medium mt-1 inline-block">
              Live on website
            </span>
          </div>
        </div>

        {/* ── Filter & Search Toolbar ── */}
        <div className="bg-white rounded-2xl p-4 border border-stone-200/80 shadow-2xs flex flex-col md:flex-row items-center justify-between gap-3">
          {/* Search */}
          <div className="relative w-full md:w-80">
            <Search className="w-4 h-4 text-[#736C66] absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Search by customer, product, comment..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-9 pr-4 py-2 text-xs sm:text-sm rounded-xl border border-stone-200 focus:outline-none focus:ring-2 focus:ring-[#0284C7] focus:border-transparent bg-stone-50/50"
            />
          </div>

          {/* Filters */}
          <div className="flex items-center gap-2.5 w-full md:w-auto justify-end">
            {/* Rating Filter */}
            <select
              aria-label="Filter by rating"
              value={filterRating}
              onChange={(e) =>
                setFilterRating(e.target.value === "all" ? "all" : Number(e.target.value))
              }
              className="px-3 py-2 text-xs rounded-xl border border-stone-200 bg-stone-50/50 text-stone-700 focus:outline-none"
            >
              <option value="all">All Ratings</option>
              <option value="5">5 Stars only</option>
              <option value="4">4 Stars</option>
              <option value="3">3 Stars</option>
            </select>

            {/* Status Filter */}
            <select
              aria-label="Filter by status"
              value={filterStatus}
              onChange={(e) => setFilterStatus(e.target.value)}
              className="px-3 py-2 text-xs rounded-xl border border-stone-200 bg-stone-50/50 text-stone-700 focus:outline-none"
            >
              <option value="all">All Status</option>
              <option value="approved">Approved / Live</option>
              <option value="pending">Pending / Hidden</option>
            </select>
          </div>
        </div>

        {/* ── Reviews Cards / Table List ── */}
        {loading ? (
          <div className="bg-white rounded-2xl p-12 text-center border border-stone-200 flex flex-col items-center justify-center">
            <div className="w-8 h-8 border-2 border-[#0284C7] border-t-transparent rounded-full animate-spin mb-3" />
            <p className="text-xs text-stone-500">Loading reviews...</p>
          </div>
        ) : filtered.length === 0 ? (
          <div className="bg-white rounded-2xl p-12 text-center border border-stone-200 flex flex-col items-center justify-center">
            <MessageSquare className="w-10 h-10 text-stone-300 mb-3" />
            <h3 className="font-bold text-stone-700 text-sm">No reviews found</h3>
            <p className="text-xs text-[#736C66] mt-1">
              Try adjusting your search or add a new review.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {filtered.map((rev) => (
              <div
                key={rev.id}
                className="bg-white rounded-2xl p-5 border border-stone-200/80 shadow-2xs hover:shadow-md transition-all flex flex-col justify-between relative group"
              >
                <div>
                  {/* Top: Stars, Status & Actions */}
                  <div className="flex items-center justify-between mb-2.5">
                    <div className="flex text-amber-400 gap-0.5">
                      {[...Array(5)].map((_, i) => (
                        <Star
                          key={i}
                          className={`w-3.5 h-3.5 ${
                            i < rev.rating
                              ? "fill-amber-400 text-amber-400"
                              : "text-stone-200"
                          }`}
                        />
                      ))}
                    </div>

                    <div className="flex items-center gap-1.5">
                      {/* Status Toggle Button */}
                      <button
                        onClick={() => handleToggleStatus(rev)}
                        title={rev.status === "approved" ? "Click to Hide" : "Click to Approve"}
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold cursor-pointer transition-colors ${
                          rev.status === "approved"
                            ? "bg-brand-primaryLight text-[#0284C7] hover:bg-brand-primaryLight"
                            : "bg-amber-50 text-amber-700 hover:bg-amber-100"
                        }`}
                      >
                        {rev.status === "approved" ? (
                          <>
                            <Eye className="w-2.5 h-2.5" />
                            <span>Live</span>
                          </>
                        ) : (
                          <>
                            <EyeOff className="w-2.5 h-2.5" />
                            <span>Hidden</span>
                          </>
                        )}
                      </button>

                      {/* Delete Button ("del pandra option") */}
                      <button
                        onClick={() => setDeleteConfirmId(rev.id)}
                        title="Delete Review"
                        className="p-1.5 rounded-lg text-[#736C66] hover:text-red-600 hover:bg-red-50 transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* Title & Comment */}
                  {rev.title && (
                    <h4 className="font-bold text-stone-900 text-sm mb-1 line-clamp-1">
                      {rev.title}
                    </h4>
                  )}
                  <p className="text-stone-600 text-xs leading-relaxed line-clamp-3 mb-3">
                    {rev.comment}
                  </p>
                </div>

                {/* Bottom Meta */}
                <div className="pt-3 border-t border-stone-100 flex items-center justify-between">
                  <div>
                    <p className="text-xs font-bold text-stone-800">{rev.name}</p>
                    {rev.location && <p className="text-[10px] text-[#736C66]">{rev.location}</p>}
                  </div>

                  <div className="text-right">
                    {rev.productName && rev.productName !== "Organic Farm Product" && (
                      <span className="text-[10px] font-medium text-brand-primaryDark bg-brand-primaryLight px-2 py-0.5 rounded border border-brand-primaryLight/60 block truncate max-w-[130px]">
                        {rev.productName}
                      </span>
                    )}
                    <span className="text-[9px] text-[#736C66] mt-0.5 block">{rev.date}</span>
                  </div>
                </div>

                {/* Delete Confirmation Overlay */}
                {deleteConfirmId === rev.id && (
                  <div className="absolute inset-0 bg-white/95 backdrop-blur-2xs rounded-2xl p-4 flex flex-col items-center justify-center text-center z-20 animate-enter">
                    <AlertCircle className="w-8 h-8 text-red-500 mb-2" />
                    <p className="text-xs font-bold text-stone-800 mb-1">
                      Delete this review?
                    </p>
                    <p className="text-[11px] text-stone-500 mb-3">
                      This action will remove it permanently.
                    </p>
                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => setDeleteConfirmId(null)}
                        className="px-3 py-1.5 rounded-lg border border-stone-200 text-xs font-semibold text-stone-600 hover:bg-stone-50"
                      >
                        Cancel
                      </button>
                      <button
                        onClick={() => handleDelete(rev.id)}
                        className="px-3 py-1.5 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-semibold shadow-xs"
                      >
                        Yes, Delete
                      </button>
                    </div>
                  </div>
                )}

              </div>
            ))}
          </div>
        )}

        {/* ── Add Review Modal ── */}
        {isAddModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs">
            <div className="bg-white rounded-3xl max-w-lg w-full p-6 sm:p-8 shadow-2xl border border-stone-200 relative animate-enter-scale">
              <button
                onClick={() => setIsAddModalOpen(false)}
                className="absolute top-5 right-5 p-2 rounded-full hover:bg-stone-100 text-[#736C66] hover:text-stone-700 transition-colors"
              >
                <X className="w-5 h-5" />
              </button>

              <div className="mb-5">
                <span className="text-xs font-bold text-[#0284C7] bg-brand-primaryLight px-2.5 py-0.5 rounded-full uppercase">
                  Admin Action
                </span>
                <h3 className="font-serif text-2xl font-bold text-stone-900 mt-1">
                  Add New Review
                </h3>
                <p className="text-stone-500 text-xs mt-0.5">
                  The review will be added directly to the live dual marquee.
                </p>
              </div>

              <form onSubmit={handleAddReview} className="space-y-4">
                {/* Rating */}
                <div>
                  <label className="block text-xs font-bold text-stone-700 uppercase tracking-wider mb-1">
                    Rating (Stars)
                  </label>
                  <div className="flex items-center gap-1.5">
                    {[1, 2, 3, 4, 5].map((s) => (
                      <button
                        key={s}
                        type="button"
                        onClick={() => setRating(s)}
                        className="p-1 hover:scale-110 transition-transform cursor-pointer"
                      >
                        <Star
                          className={`w-6 h-6 ${
                            s <= rating ? "fill-amber-400 text-amber-400" : "text-stone-200"
                          }`}
                        />
                      </button>
                    ))}
                    <span className="text-xs font-bold text-stone-700 ml-2">{rating} Stars</span>
                  </div>
                </div>

                {/* Name & Location */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-stone-700 mb-1">
                      Customer Name *
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. Priya Venkatesh"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      className="w-full px-3.5 py-2 text-sm rounded-xl border border-stone-200 focus:outline-none focus:ring-2 focus:ring-[#0284C7] bg-stone-50/50"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-stone-700 mb-1">
                      Location / City
                    </label>
                    <input
                      type="text"
                      placeholder="e.g. Coimbatore, Tamil Nadu"
                      value={location}
                      onChange={(e) => setLocation(e.target.value)}
                      className="w-full px-3.5 py-2 text-sm rounded-xl border border-stone-200 focus:outline-none focus:ring-2 focus:ring-[#0284C7] bg-stone-50/50"
                    />
                  </div>
                </div>

                {/* Product Purchased */}
                <div>
                  <label className="block text-xs font-semibold text-stone-700 mb-1">
                    Product
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. Neem Wood Comb"
                    value={productName}
                    onChange={(e) => setProductName(e.target.value)}
                    className="w-full px-3.5 py-2 text-sm rounded-xl border border-stone-200 focus:outline-none focus:ring-2 focus:ring-[#0284C7] bg-stone-50/50"
                  />
                </div>

                {/* Title */}
                <div>
                  <label className="block text-xs font-semibold text-stone-700 mb-1">
                    Headline / Summary
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. Gentle on my hair"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    className="w-full px-3.5 py-2 text-sm rounded-xl border border-stone-200 focus:outline-none focus:ring-2 focus:ring-[#0284C7] bg-stone-50/50"
                  />
                </div>

                {/* Comment */}
                <div>
                  <label className="block text-xs font-semibold text-stone-700 mb-1">
                    Review Text *
                  </label>
                  <textarea
                    required
                    rows={3}
                    placeholder="Customer's feedback details..."
                    value={comment}
                    onChange={(e) => setComment(e.target.value)}
                    className="w-full px-3.5 py-2 text-sm rounded-xl border border-stone-200 focus:outline-none focus:ring-2 focus:ring-[#0284C7] bg-stone-50/50 resize-none"
                  />
                </div>

                <div className="flex items-center justify-end gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => setIsAddModalOpen(false)}
                    className="px-4 py-2 rounded-xl border border-stone-200 text-xs font-semibold text-stone-600 hover:bg-stone-50"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="px-5 py-2 rounded-xl bg-[#0284C7] hover:bg-[#015801] text-white text-xs font-semibold shadow-xs disabled:opacity-50"
                  >
                    {submitting ? "Adding..." : "Save Review"}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

      </div>
    </AdminShell>
  );
}
