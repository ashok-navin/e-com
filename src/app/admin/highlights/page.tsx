"use client";

import React, { useState, useEffect, useRef } from "react";
import { AdminShell } from "@/components/admin/AdminShell";
import {
  Film,
  Plus,
  Trash2,
  Upload,
  Eye,
  EyeOff,
  ArrowUp,
  ArrowDown,
  Edit3,
  Check,
  X,
  Loader2,
  Play,
} from "lucide-react";

interface HighlightVideo {
  id: number;
  title: string;
  caption?: string;
  videoUrl: string;
  thumbnailUrl?: string;
  productSlug?: string;
  sortOrder: number;
  isActive: boolean;
}

export default function AdminHighlightsPage() {
  const [videos, setVideos] = useState<HighlightVideo[]>([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Add / Edit Form State
  const [editingId, setEditingId] = useState<number | null>(null);
  const [title, setTitle] = useState("");
  const [caption, setCaption] = useState("");
  const [videoUrl, setVideoUrl] = useState("");
  const [productSlug, setProductSlug] = useState("");
  const [isActive, setIsActive] = useState(true);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const loadVideos = async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/admin/highlights", { cache: "no-store" });
      const data = await res.json();
      if (data?.success && Array.isArray(data.videos)) {
        setVideos(data.videos);
      } else {
        setError(data?.error || "Failed to load highlight videos.");
      }
    } catch {
      setError("Network error while loading highlights.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadVideos();
  }, []);

  const resetForm = () => {
    setEditingId(null);
    setTitle("");
    setCaption("");
    setVideoUrl("");
    setProductSlug("");
    setIsActive(true);
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const handleVideoFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    setNotice(null);
    setUploading(true);
    try {
      const formData = new FormData();
      formData.append("file", file);
      const res = await fetch("/api/admin/highlights/upload", {
        method: "POST",
        body: formData,
      });
      const data = await res.json();
      if (!res.ok || !data?.success) {
        setError(data?.error || "Video upload failed.");
        return;
      }
      setVideoUrl(data.url);
      if (!title.trim()) {
        const cleanName = file.name.replace(/\.[^.]+$/, "").replace(/[-_]+/g, " ").trim();
        if (cleanName) setTitle(cleanName);
      }
      setNotice("Video uploaded! Click Save to add it to Our Highlights.");
    } catch {
      setError("Upload failed. Please check file size (max 50 MB) and format (MP4/MOV/WebM).");
    } finally {
      setUploading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    if (!title.trim()) {
      setError("Please enter a title for the video.");
      return;
    }
    if (!videoUrl.trim()) {
      setError("Please upload a portrait video or enter a video URL.");
      return;
    }

    setSaving(true);
    try {
      const method = editingId ? "PUT" : "POST";
      const payload = {
        ...(editingId ? { id: editingId } : {}),
        title: title.trim(),
        caption: caption.trim() || undefined,
        videoUrl: videoUrl.trim(),
        productSlug: productSlug.trim() || undefined,
        isActive,
      };
      const res = await fetch("/api/admin/highlights", {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok || !data?.success) {
        setError(data?.error || "Failed to save video.");
        return;
      }
      setNotice(editingId ? "Highlight video updated!" : "Highlight video added to storefront!");
      resetForm();
      await loadVideos();
    } catch {
      setError("Failed to save highlight video.");
    } finally {
      setSaving(false);
    }
  };

  const startEdit = (v: HighlightVideo) => {
    setEditingId(v.id);
    setTitle(v.title);
    setCaption(v.caption || "");
    setVideoUrl(v.videoUrl);
    setProductSlug(v.productSlug || "");
    setIsActive(v.isActive);
    setError(null);
    setNotice(null);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleToggleActive = async (v: HighlightVideo) => {
    try {
      const res = await fetch("/api/admin/highlights", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: v.id, isActive: !v.isActive }),
      });
      if (res.ok) {
        setVideos((prev) =>
          prev.map((item) => (item.id === v.id ? { ...item, isActive: !v.isActive } : item))
        );
      }
    } catch {
      setError("Could not toggle visibility.");
    }
  };

  const handleDelete = async (id: number) => {
    if (!confirm("Delete this highlight video?")) return;
    try {
      const res = await fetch(`/api/admin/highlights?id=${id}`, { method: "DELETE" });
      if (res.ok) {
        setVideos((prev) => prev.filter((item) => item.id !== id));
        if (editingId === id) resetForm();
      }
    } catch {
      setError("Could not delete video.");
    }
  };

  const handleMove = async (index: number, dir: -1 | 1) => {
    const target = index + dir;
    if (target < 0 || target >= videos.length) return;
    const next = [...videos];
    const [moved] = next.splice(index, 1);
    next.splice(target, 0, moved);
    setVideos(next);
    try {
      await fetch("/api/admin/highlights", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ order: next.map((v) => v.id) }),
      });
    } catch {
      loadVideos();
    }
  };

  return (
    <AdminShell>
      <div className="max-w-6xl mx-auto space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-[#0F2942] flex items-center gap-2.5">
              <Film className="w-6 h-6 text-[#0284C7]" />
              Our Highlights (Portrait Videos)
            </h1>
            <p className="text-sm text-[#66584E] mt-1">
              Upload and manage portrait videos (9:16) displayed in the scrollable Our Highlights section on the home page. You can add as many videos as you like.
            </p>
          </div>
          <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#E0F2FE] text-[#0284C7] text-xs font-bold self-start">
            {videos.length} Video{videos.length === 1 ? "" : "s"} Added
          </span>
        </div>

        {error && (
          <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-red-700 text-sm font-medium">
            {error}
          </div>
        )}
        {notice && (
          <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700 text-sm font-medium">
            {notice}
          </div>
        )}

        {/* Add / Edit Form */}
        <form
          onSubmit={handleSubmit}
          className="bg-white rounded-2xl border border-[#CFE7FA] p-5 sm:p-6 shadow-sm grid grid-cols-1 lg:grid-cols-12 gap-6"
        >
          <div className="lg:col-span-8 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-[#0F2942]">
                {editingId ? "Edit Highlight Video" : "Add New Highlight Video"}
              </h2>
              {editingId && (
                <button
                  type="button"
                  onClick={resetForm}
                  className="text-xs text-[#66584E] hover:text-[#0F2942] inline-flex items-center gap-1"
                >
                  <X className="w-3.5 h-3.5" /> Cancel Edit
                </button>
              )}
            </div>

            <div>
              <label className="block text-xs font-bold text-[#0F2942] uppercase tracking-wider mb-1.5">
                Upload Portrait Video (MP4 / MOV / WebM, max 50 MB)
              </label>
              <div className="flex flex-wrap items-center gap-3">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="video/mp4,video/quicktime,video/webm,.mp4,.mov,.m4v,.webm"
                  onChange={handleVideoFileChange}
                  className="hidden"
                  id="highlight-video-upload"
                />
                <label
                  htmlFor="highlight-video-upload"
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#0284C7] hover:bg-[#0369A1] text-white text-sm font-semibold cursor-pointer transition-colors"
                >
                  {uploading ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      Uploading...
                    </>
                  ) : (
                    <>
                      <Upload className="w-4 h-4" />
                      Choose Video File
                    </>
                  )}
                </label>
                <span className="text-xs text-[#66584E]">
                  Recommended: Vertical 9:16 portrait video
                </span>
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-[#0F2942] uppercase tracking-wider mb-1.5">
                Video URL (auto-filled on upload, or paste URL)
              </label>
              <input
                type="text"
                value={videoUrl}
                onChange={(e) => setVideoUrl(e.target.value)}
                placeholder="/uploads/highlights/..."
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#CFE7FA] text-sm text-[#0F2942] focus:outline-none focus:border-[#0284C7]"
                required
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold text-[#0F2942] uppercase tracking-wider mb-1.5">
                  Title *
                </label>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. Chocolate Bouquet Packing"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#CFE7FA] text-sm text-[#0F2942] focus:outline-none focus:border-[#0284C7]"
                  required
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-[#0F2942] uppercase tracking-wider mb-1.5">
                  Product Slug (optional)
                </label>
                <input
                  type="text"
                  value={productSlug}
                  onChange={(e) => setProductSlug(e.target.value)}
                  placeholder="e.g. signature-chocolate-bouquet"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#CFE7FA] text-sm text-[#0F2942] focus:outline-none focus:border-[#0284C7]"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-[#0F2942] uppercase tracking-wider mb-1.5">
                Short Caption (optional)
              </label>
              <input
                type="text"
                value={caption}
                onChange={(e) => setCaption(e.target.value)}
                placeholder="e.g. Handcrafted surprise for birthdays & anniversaries"
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#CFE7FA] text-sm text-[#0F2942] focus:outline-none focus:border-[#0284C7]"
              />
            </div>

            <div className="flex items-center justify-between pt-2">
              <label className="inline-flex items-center gap-2 text-sm font-medium text-[#0F2942] cursor-pointer">
                <input
                  type="checkbox"
                  checked={isActive}
                  onChange={(e) => setIsActive(e.target.checked)}
                  className="w-4 h-4 rounded border-[#CFE7FA] text-[#0284C7]"
                />
                Show on storefront
              </label>

              <button
                type="submit"
                disabled={saving || uploading}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#0F2942] hover:bg-[#1a3c5e] text-white text-sm font-semibold disabled:opacity-50 transition-colors"
              >
                {saving ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : editingId ? (
                  <Check className="w-4 h-4" />
                ) : (
                  <Plus className="w-4 h-4" />
                )}
                {editingId ? "Update Video" : "Add Highlight Video"}
              </button>
            </div>
          </div>

          {/* Portrait 9:16 Live Preview */}
          <div className="lg:col-span-4 flex flex-col items-center justify-center">
            <span className="text-xs font-bold text-[#66584E] uppercase tracking-wider mb-2">
              Portrait Preview (9:16)
            </span>
            <div className="w-[180px] aspect-[9/16] rounded-2xl bg-[#0F2942] border-2 border-[#CFE7FA] overflow-hidden flex items-center justify-center relative shadow-inner">
              {videoUrl ? (
                <video
                  key={videoUrl}
                  src={videoUrl}
                  controls
                  playsInline
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="text-center px-4 text-[#8BBCE5]">
                  <Play className="w-8 h-8 mx-auto mb-2 opacity-70" />
                  <p className="text-xs">Upload a video to preview portrait view</p>
                </div>
              )}
            </div>
          </div>
        </form>

        {/* Uploaded Videos List */}
        <div className="bg-white rounded-2xl border border-[#CFE7FA] p-5 sm:p-6 shadow-sm">
          <h2 className="text-base font-bold text-[#0F2942] mb-4">
            Uploaded Highlight Videos
          </h2>

          {loading ? (
            <div className="py-12 flex justify-center">
              <Loader2 className="w-6 h-6 animate-spin text-[#0284C7]" />
            </div>
          ) : videos.length === 0 ? (
            <div className="py-12 text-center text-[#66584E] text-sm">
              No highlight videos uploaded yet. Use the form above to upload your first portrait video!
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
              {videos.map((v, idx) => (
                <div
                  key={v.id}
                  className={`rounded-2xl border overflow-hidden flex flex-col bg-[#F8FBFF] ${
                    v.isActive ? "border-[#CFE7FA]" : "border-slate-200 opacity-70"
                  }`}
                >
                  <div className="relative aspect-[9/16] bg-[#0F2942]">
                    <video
                      src={v.videoUrl}
                      controls
                      playsInline
                      preload="metadata"
                      className="w-full h-full object-cover"
                    />
                    <span
                      className={`absolute top-2.5 left-2.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                        v.isActive
                          ? "bg-emerald-500 text-white"
                          : "bg-slate-700 text-white"
                      }`}
                    >
                      {v.isActive ? "Active" : "Hidden"}
                    </span>
                  </div>

                  <div className="p-3.5 flex-1 flex flex-col justify-between gap-3">
                    <div>
                      <h3 className="font-bold text-sm text-[#0F2942] line-clamp-1">
                        {v.title}
                      </h3>
                      {v.caption && (
                        <p className="text-xs text-[#66584E] line-clamp-2 mt-0.5">
                          {v.caption}
                        </p>
                      )}
                    </div>

                    <div className="flex items-center justify-between pt-2 border-t border-[#E0F2FE]">
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => handleMove(idx, -1)}
                          disabled={idx === 0}
                          title="Move left"
                          className="p-1.5 rounded-lg hover:bg-[#E0F2FE] text-[#0F2942] disabled:opacity-30"
                        >
                          <ArrowUp className="w-3.5 h-3.5 -rotate-90" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleMove(idx, 1)}
                          disabled={idx === videos.length - 1}
                          title="Move right"
                          className="p-1.5 rounded-lg hover:bg-[#E0F2FE] text-[#0F2942] disabled:opacity-30"
                        >
                          <ArrowDown className="w-3.5 h-3.5 -rotate-90" />
                        </button>
                      </div>

                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => handleToggleActive(v)}
                          title={v.isActive ? "Hide" : "Show"}
                          className="p-1.5 rounded-lg hover:bg-[#E0F2FE] text-[#0F2942]"
                        >
                          {v.isActive ? (
                            <Eye className="w-4 h-4" />
                          ) : (
                            <EyeOff className="w-4 h-4" />
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => startEdit(v)}
                          title="Edit"
                          className="p-1.5 rounded-lg hover:bg-[#E0F2FE] text-[#0284C7]"
                        >
                          <Edit3 className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(v.id)}
                          title="Delete"
                          className="p-1.5 rounded-lg hover:bg-red-50 text-red-600"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </AdminShell>
  );
}
