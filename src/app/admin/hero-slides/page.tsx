"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  Crosshair,
  GalleryHorizontal,
  ImagePlus,
  Loader2,
  Monitor,
  Pencil,
  Plus,
  Power,
  Smartphone,
  Trash2,
  X,
} from "lucide-react";
import { AdminShell } from "@/components/admin/AdminShell";
import { PageHeader } from "@/components/admin/ui/PageHeader";
import { TonePill, type StatusTone } from "@/components/ui/StatusTone";
import { HeroSlideFrame } from "@/components/home/HeroSlider";
import { artworkAspect, imageQuality, isLive, MAX_SLIDES, type HeroSlide } from "@/lib/hero-slide-rules";
import { ConfirmDialog } from "../products/_components/ConfirmDialog";
import { AdminToast, useAdminToast } from "../products/_components/AdminToast";

/**
 * Renders the slide on a real-size virtual screen (1280px desktop, 390px phone) and scales it down to
 * fit, so text size, wrapping and cropping match what shoppers actually see.
 */
/** Preview height: finished-artwork banners keep their own shape (as on the live page), others use the full-bleed frame. */
function previewHeight(slide: HeroSlide | null, device: "desktop" | "mobile"): number {
  const width = device === "desktop" ? 1280 : 390;
  const art = slide && slide.desktopImage && slide.desktopWidth && slide.desktopHeight ? artworkAspect([slide]) : null;
  if (!art) return device === "desktop" ? 560 : 693;
  return Math.round(width / (device === "desktop" ? art.desktop : art.mobile));
}

function ScaledStage({ width, height, children }: { width: number; height: number; children: React.ReactNode }) {
  const outer = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(0);
  useEffect(() => {
    const el = outer.current;
    if (!el) return;
    const update = () => setScale(el.clientWidth / width);
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, [width]);
  return (
    <div ref={outer} className="relative w-full overflow-hidden rounded-2xl bg-[#0F2942] shadow-card" style={{ aspectRatio: `${width} / ${height}` }}>
      {scale > 0 && (
        <div className="absolute left-0 top-0 origin-top-left" style={{ width, height, transform: `scale(${scale})`, containerType: "inline-size" }}>
          {children}
        </div>
      )}
    </div>
  );
}

type Draft = Omit<HeroSlide, "id" | "sortOrder" | "updatedAt"> & { id?: number };

const EMPTY: Draft = {
  desktopImage: "",
  desktopWidth: 0,
  desktopHeight: 0,
  altText: "",
  focalX: 50,
  focalY: 50,
  textTheme: "light",
  textPosition: "left",
  isActive: true,
};

const inputCls =
  "w-full min-h-[44px] px-3.5 py-2.5 text-sm rounded-xl border border-stone-200 bg-white text-[#0F2942] focus:outline-none focus:border-[#0284C7] focus:ring-2 focus:ring-[#0284C7]/10";
const labelCls = "block text-xs font-semibold text-stone-600 mb-1.5";

function slideState(s: HeroSlide): { label: string; tone: StatusTone } {
  if (!s.isActive) return { label: "Off", tone: "neutral" };
  if (s.startsAt && Date.parse(s.startsAt) > Date.now()) return { label: "Scheduled", tone: "acknowledged" };
  if (s.endsAt && Date.parse(s.endsAt) <= Date.now()) return { label: "Ended", tone: "neutral" };
  return { label: "Live", tone: "success" };
}

const toLocalInput = (iso?: string) => {
  if (!iso) return "";
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
};

function QualityNote({ variant, width, height }: { variant: "desktop" | "mobile"; width?: number; height?: number }) {
  if (!width || !height) return null;
  const q = imageQuality(variant, width, height);
  const tone = q.level === "good" ? "text-[#2F6B3A]" : q.level === "soft" ? "text-[#7A5F14]" : "text-[#0369A1]";
  return <p className={`text-[11px] mt-1.5 ${tone}`}>{q.message}</p>;
}

/* ───────────── Image upload + focal point ───────────── */

function ImageField({
  variant,
  url,
  width,
  height,
  focal,
  onUploaded,
  onFocal,
  onClear,
}: {
  variant: "desktop" | "mobile";
  url?: string;
  width?: number;
  height?: number;
  focal: { x: number; y: number };
  onUploaded: (u: { url: string; width: number; height: number }) => void;
  onFocal?: (x: number, y: number) => void;
  onClear?: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);

  const upload = async (file: File) => {
    setBusy(true);
    setError("");
    try {
      const fd = new FormData();
      fd.append("file", file);
      fd.append("variant", variant);
      const res = await fetch("/api/admin/hero-slides/upload", { method: "POST", body: fd });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) setError(data.error || "Upload failed.");
      else onUploaded({ url: data.url, width: data.width, height: data.height });
    } catch {
      setError("Network error. Try again.");
    } finally {
      setBusy(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  };

  return (
    <div>
      <p className={labelCls}>
        {variant === "desktop" ? "Desktop image (required)" : "Mobile image (optional, portrait)"}
      </p>
      <div
        className={`relative rounded-xl border-2 border-dashed overflow-hidden bg-stone-50 ${
          variant === "desktop" ? "aspect-[12/5]" : "aspect-[4/5] max-w-[220px]"
        } ${url ? "border-transparent" : "border-stone-300"}`}
      >
        {url ? (
          <>
            {/* eslint-disable-next-line @next/next/no-img-element -- admin preview of the uploaded file */}
            <img
              src={url}
              alt=""
              className={`absolute inset-0 w-full h-full object-cover ${onFocal ? "cursor-crosshair" : ""}`}
              style={{ objectPosition: `${focal.x}% ${focal.y}%` }}
              onClick={(e) => {
                if (!onFocal) return;
                const r = e.currentTarget.getBoundingClientRect();
                onFocal(Math.round(((e.clientX - r.left) / r.width) * 100), Math.round(((e.clientY - r.top) / r.height) * 100));
              }}
            />
            {onFocal && (
              <span
                aria-hidden="true"
                className="absolute w-6 h-6 -ml-3 -mt-3 rounded-full border-2 border-white shadow-[0_0_0_2px_#0284C7] pointer-events-none"
                style={{ left: `${focal.x}%`, top: `${focal.y}%` }}
              />
            )}
          </>
        ) : (
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            className="absolute inset-0 flex flex-col items-center justify-center gap-2 text-stone-500 hover:text-[#0284C7]"
          >
            {busy ? <Loader2 className="w-6 h-6 animate-spin motion-status" aria-hidden="true" /> : <ImagePlus className="w-6 h-6" aria-hidden="true" />}
            <span className="text-xs font-semibold">{busy ? "Uploading…" : "Choose image"}</span>
            <span className="text-[11px] text-[#736C66]">
              {variant === "desktop" ? "2400×1000 or larger, JPEG/PNG/WebP" : "1080×1350 or larger"}
            </span>
          </button>
        )}
      </div>
      <input
        ref={inputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/avif"
        className="sr-only"
        aria-label={`Upload ${variant} image`}
        onChange={(e) => e.target.files?.[0] && upload(e.target.files[0])}
      />
      <QualityNote variant={variant} width={width} height={height} />
      {url && (
        <div className="flex flex-wrap items-center gap-3 mt-2">
          <button type="button" onClick={() => inputRef.current?.click()} className="text-xs font-semibold text-[#0284C7] hover:underline" disabled={busy}>
            {busy ? "Uploading…" : "Replace"}
          </button>
          {onClear && (
            <button type="button" onClick={onClear} className="text-xs font-semibold text-stone-500 hover:underline">
              Remove
            </button>
          )}
          {onFocal && (
            <span className="text-[11px] text-stone-500 inline-flex items-center gap-1">
              <Crosshair className="w-3 h-3" aria-hidden="true" /> Click the photo to set what must stay visible when cropped
            </span>
          )}
        </div>
      )}
      {error && <p className="text-xs text-[#0369A1] mt-1.5" role="alert">{error}</p>}
    </div>
  );
}

/* ───────────── Page ───────────── */

export default function HeroSlidesPage() {
  const [slides, setSlides] = useState<HeroSlide[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [draft, setDraft] = useState<Draft | null>(null);
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<HeroSlide | null>(null);
  const [device, setDevice] = useState<"desktop" | "mobile">("desktop");
  const { toast, show, dismiss } = useAdminToast();

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/admin/hero-slides", { cache: "no-store" });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.error);
      setSlides(data.slides);
      setLoadError("");
    } catch (err) {
      setLoadError(err instanceof Error && err.message ? err.message : "Slides could not be loaded.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => setDraft((d) => (d ? { ...d, [k]: v } : d));

  const save = async () => {
    if (!draft) return;
    setSaving(true);
    try {
      const res = await fetch("/api/admin/hero-slides", {
        method: draft.id ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(draft),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) {
        show(data.error || "Could not save the slide.", "error");
        return;
      }
      show(draft.id ? "Slide updated. It's live on the home page." : "Slide added to the home page.");
      setDraft(null);
      await load();
    } finally {
      setSaving(false);
    }
  };

  const toggle = async (s: HeroSlide) => {
    setBusyId(s.id);
    const res = await fetch("/api/admin/hero-slides", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: s.id, isActive: !s.isActive }),
    });
    setBusyId(null);
    if (res.ok) {
      show(s.isActive ? "Slide switched off." : "Slide switched on.");
      load();
    } else show("Could not change the slide.", "error");
  };

  const move = async (index: number, dir: -1 | 1) => {
    const next = [...slides];
    const j = index + dir;
    if (j < 0 || j >= next.length) return;
    [next[index], next[j]] = [next[j], next[index]];
    setSlides(next);
    const res = await fetch("/api/admin/hero-slides", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ order: next.map((s) => s.id) }),
    });
    if (!res.ok) {
      show("Could not save the order.", "error");
      load();
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setBusyId(deleteTarget.id);
    const res = await fetch(`/api/admin/hero-slides?id=${deleteTarget.id}`, { method: "DELETE" });
    setBusyId(null);
    setDeleteTarget(null);
    if (res.ok) {
      show("Slide deleted.");
      load();
    } else show("Could not delete the slide.", "error");
  };

  const liveCount = slides.filter((s) => isLive(s)).length;
  const previewSlide: HeroSlide | null =
    draft && draft.desktopImage ? { ...draft, id: draft.id ?? 0, sortOrder: 0 } : null;

  return (
    <AdminShell title="Home Hero Slides">
      <AdminToast toast={toast} onDismiss={dismiss} />
      <ConfirmDialog
        open={deleteTarget !== null}
        tone="danger"
        title="Delete this slide?"
        description="It disappears from the home page straight away. The uploaded images stay on the server."
        confirmLabel="Delete slide"
        busy={Boolean(deleteTarget && busyId === deleteTarget.id)}
        onConfirm={confirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />

      <div className="mb-6">
        <PageHeader
          icon={GalleryHorizontal}
          eyebrow="Storefront"
          title="Home Hero Slides"
          description={
            <>
              The banners that play at the top of the home page, in this order. {liveCount > 0 ? `${liveCount} live now.` : "None live: the home page shows the standard hero."}
            </>
          }
          actions={
            <button
              type="button"
              onClick={() => {
                setDevice("desktop");
                setDraft({ ...EMPTY });
              }}
              disabled={slides.length >= MAX_SLIDES}
              className="btn-shine inline-flex items-center gap-2 min-h-[44px] px-5 rounded-xl bg-[#0F2942] text-white text-sm font-semibold disabled:opacity-50"
            >
              <Plus className="w-4 h-4" aria-hidden="true" /> Add slide
            </button>
          }
        />
      </div>

      {loading ? (
        <p className="text-sm text-stone-500 flex items-center gap-2">
          <Loader2 className="w-4 h-4 animate-spin motion-status" aria-hidden="true" /> Loading slides…
        </p>
      ) : loadError ? (
        <div className="rounded-2xl border border-[#F3C7C9] bg-[#E0F2FE] p-5 text-sm text-[#0369A1]">
          {loadError}{" "}
          <button type="button" onClick={load} className="font-semibold underline">
            Try again
          </button>
        </div>
      ) : slides.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-stone-300 bg-white p-10 text-center animate-enter">
          <GalleryHorizontal className="w-10 h-10 mx-auto text-[#38BDF8]" aria-hidden="true" />
          <h2 className="font-serif text-xl font-bold text-[#0F2942] mt-3">No slides yet</h2>
          <p className="text-sm text-stone-500 mt-1 max-w-md mx-auto">
            Add your first banner. Use a wide photo (2400×1000 or larger) and put the heading and button in the text fields,
            so they stay sharp and readable on phones.
          </p>
          <button
            type="button"
            onClick={() => setDraft({ ...EMPTY })}
            className="btn-shine mt-5 inline-flex items-center gap-2 min-h-[44px] px-5 rounded-xl bg-[#0284C7] text-white text-sm font-semibold"
          >
            <Plus className="w-4 h-4" aria-hidden="true" /> Add first slide
          </button>
        </div>
      ) : (
        <ol className="grid gap-4" aria-label="Slides, in playing order">
          {slides.map((s, i) => {
            const st = slideState(s);
            const q = imageQuality("desktop", s.desktopWidth, s.desktopHeight);
            return (
              <li key={s.id} className="bg-white rounded-2xl border border-stone-200 shadow-card overflow-hidden flex flex-col sm:flex-row animate-enter">
                <div className="relative sm:w-72 aspect-[12/5] sm:aspect-auto bg-stone-100 shrink-0">
                  {/* eslint-disable-next-line @next/next/no-img-element -- admin thumbnail */}
                  <img src={s.desktopImage} alt="" className="absolute inset-0 w-full h-full object-cover" style={{ objectPosition: `${s.focalX}% ${s.focalY}%` }} />
                  <span className="absolute top-2 left-2 font-accent text-[10px] px-2 py-1 rounded-full bg-[#0F2942]/85 text-[#E8D399]">
                    {String(i + 1).padStart(2, "0")}
                  </span>
                </div>
                <div className="flex-1 p-4 sm:p-5 flex flex-col gap-2 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <TonePill tone={st.tone}>{st.label}</TonePill>
                    <TonePill tone={q.level === "good" ? "success" : "warning"}>{q.level === "good" ? "Sharp" : "May look soft"}</TonePill>
                    {!s.mobileImage && <TonePill tone="neutral">No mobile image</TonePill>}
                  </div>
                  <p className="font-serif text-lg font-bold text-[#0F2942] truncate">{s.heading || s.altText}</p>
                  {s.subtitle && <p className="text-sm text-stone-500 line-clamp-1">{s.subtitle}</p>}
                  {s.ctaHref && (
                    <p className="text-xs text-stone-500">
                      {s.ctaLabel ? (
                        <>
                          Button: <span className="font-semibold text-stone-700">{s.ctaLabel}</span> → {s.ctaHref}
                        </>
                      ) : (
                        <>Whole banner links to {s.ctaHref}</>
                      )}
                    </p>
                  )}
                  <div className="mt-auto pt-2 flex flex-wrap items-center gap-1.5">
                    <button type="button" onClick={() => move(i, -1)} disabled={i === 0} aria-label={`Move slide ${i + 1} up`} className="w-10 h-10 rounded-lg border border-stone-200 flex items-center justify-center disabled:opacity-30 hover:bg-stone-50">
                      <ArrowUp className="w-4 h-4" aria-hidden="true" />
                    </button>
                    <button type="button" onClick={() => move(i, 1)} disabled={i === slides.length - 1} aria-label={`Move slide ${i + 1} down`} className="w-10 h-10 rounded-lg border border-stone-200 flex items-center justify-center disabled:opacity-30 hover:bg-stone-50">
                      <ArrowDown className="w-4 h-4" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setDevice("desktop");
                        setDraft({ ...s });
                      }}
                      className="inline-flex items-center gap-1.5 min-h-[40px] px-3 rounded-lg border border-stone-200 text-xs font-semibold hover:bg-stone-50"
                    >
                      <Pencil className="w-3.5 h-3.5" aria-hidden="true" /> Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => toggle(s)}
                      disabled={busyId === s.id}
                      className="inline-flex items-center gap-1.5 min-h-[40px] px-3 rounded-lg border border-stone-200 text-xs font-semibold hover:bg-stone-50"
                    >
                      <Power className="w-3.5 h-3.5" aria-hidden="true" /> {s.isActive ? "Switch off" : "Switch on"}
                    </button>
                    <button type="button" onClick={() => setDeleteTarget(s)} aria-label={`Delete slide ${i + 1}`} className="ml-auto w-10 h-10 rounded-lg text-[#736C66] hover:text-[#0284C7] flex items-center justify-center">
                      <Trash2 className="w-4 h-4" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              </li>
            );
          })}
        </ol>
      )}

      {/* ───────── Editor ───────── */}
      {draft && (
        <div className="fixed inset-0 z-50 flex justify-end" role="dialog" aria-modal="true" aria-labelledby="slide-editor-title">
          <button type="button" aria-label="Close editor" className="absolute inset-0 bg-[#0F2942]/50 backdrop-blur-[2px] animate-fade-in" onClick={() => !saving && setDraft(null)} />
          <div className="relative w-full max-w-6xl h-full overflow-y-auto bg-[#F4FAFF] shadow-2xl animate-slide-in-right">
            <div className="sticky top-0 z-10 flex items-center justify-between gap-3 px-5 sm:px-8 py-4 bg-white/90 backdrop-blur border-b border-stone-200">
              <h2 id="slide-editor-title" className="font-serif text-xl font-bold text-[#0F2942]">
                {draft.id ? "Edit slide" : "New slide"}
              </h2>
              <div className="flex items-center gap-2">
                <button type="button" onClick={() => setDraft(null)} disabled={saving} className="min-h-[44px] px-4 rounded-xl text-sm font-semibold text-stone-600 hover:bg-stone-100">
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={save}
                  disabled={saving || !draft.desktopImage || !draft.altText.trim()}
                  className="btn-shine inline-flex items-center gap-2 min-h-[44px] px-5 rounded-xl bg-[#0284C7] text-white text-sm font-semibold disabled:opacity-50"
                >
                  {saving && <Loader2 className="w-4 h-4 animate-spin motion-status" aria-hidden="true" />} {draft.id ? "Save changes" : "Add slide"}
                </button>
                <button type="button" onClick={() => setDraft(null)} aria-label="Close" className="w-11 h-11 rounded-xl hover:bg-stone-100 flex items-center justify-center lg:hidden">
                  <X className="w-5 h-5" aria-hidden="true" />
                </button>
              </div>
            </div>

            <div className="grid lg:grid-cols-[minmax(0,1fr)_420px] gap-6 p-5 sm:p-8">
              {/* Live preview */}
              <section aria-label="Live preview" className="order-2 lg:order-1 space-y-3">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-bold uppercase tracking-wider text-stone-500">Live preview</p>
                  <div className="inline-flex rounded-xl border border-stone-200 bg-white p-1" role="group" aria-label="Preview device">
                    {(["desktop", "mobile"] as const).map((d) => (
                      <button
                        key={d}
                        type="button"
                        aria-pressed={device === d}
                        onClick={() => setDevice(d)}
                        className={`inline-flex items-center gap-1.5 min-h-[36px] px-3 rounded-lg text-xs font-semibold ${device === d ? "bg-[#0F2942] text-white" : "text-stone-600"}`}
                      >
                        {d === "desktop" ? <Monitor className="w-3.5 h-3.5" aria-hidden="true" /> : <Smartphone className="w-3.5 h-3.5" aria-hidden="true" />}
                        {d === "desktop" ? "Desktop" : "Mobile"}
                      </button>
                    ))}
                  </div>
                </div>
                <div className={`mx-auto ${device === "desktop" ? "w-full" : "w-[300px]"}`}>
                  <ScaledStage width={device === "desktop" ? 1280 : 390} height={previewHeight(previewSlide, device)}>
                    {previewSlide ? (
                      <HeroSlideFrame key={`${device}-${JSON.stringify(previewSlide)}`} slide={previewSlide} index={0} total={1} preview={device} />
                    ) : (
                      <p className="absolute inset-0 flex items-center justify-center text-2xl text-white/60">Upload a desktop image to preview</p>
                    )}
                  </ScaledStage>
                </div>
                <p className="text-[11px] text-stone-500">
                  The preview uses the same component as the home page. Text sizes adapt to the real screen width.
                </p>
              </section>

              {/* Form */}
              <section aria-label="Slide details" className="order-1 lg:order-2 space-y-5">
                <ImageField
                  variant="desktop"
                  url={draft.desktopImage}
                  width={draft.desktopWidth}
                  height={draft.desktopHeight}
                  focal={{ x: draft.focalX, y: draft.focalY }}
                  onUploaded={(u) => setDraft((d) => (d ? { ...d, desktopImage: u.url, desktopWidth: u.width, desktopHeight: u.height } : d))}
                  onFocal={(x, y) => setDraft((d) => (d ? { ...d, focalX: x, focalY: y } : d))}
                />
                <ImageField
                  variant="mobile"
                  url={draft.mobileImage}
                  width={draft.mobileWidth}
                  height={draft.mobileHeight}
                  focal={{ x: draft.focalX, y: draft.focalY }}
                  onUploaded={(u) => setDraft((d) => (d ? { ...d, mobileImage: u.url, mobileWidth: u.width, mobileHeight: u.height } : d))}
                  onClear={() => setDraft((d) => (d ? { ...d, mobileImage: undefined, mobileWidth: undefined, mobileHeight: undefined } : d))}
                />

                <div>
                  <label htmlFor="hs-alt" className={labelCls}>Image description (alt text, required)</label>
                  <input id="hs-alt" className={inputCls} maxLength={200} value={draft.altText} onChange={(e) => set("altText", e.target.value)} placeholder="e.g. Handmade pastel rose bouquet with satin ribbon" />
                </div>

                <fieldset className="space-y-4 rounded-2xl border border-stone-200 bg-white p-4">
                  <legend className="px-1 text-xs font-bold uppercase tracking-wider text-stone-500">Text on the banner (optional)</legend>
                  <div>
                    <label htmlFor="hs-eyebrow" className={labelCls}>Small label</label>
                    <input id="hs-eyebrow" className={inputCls} maxLength={60} value={draft.eyebrow || ""} onChange={(e) => set("eyebrow", e.target.value)} placeholder="e.g. New collection" />
                  </div>
                  <div>
                    <label htmlFor="hs-heading" className={labelCls}>Heading</label>
                    <input id="hs-heading" className={inputCls} maxLength={90} value={draft.heading || ""} onChange={(e) => set("heading", e.target.value)} placeholder="e.g. Homemade Bouquets" />
                  </div>
                  <div>
                    <label htmlFor="hs-sub" className={labelCls}>Subtitle</label>
                    <textarea id="hs-sub" rows={2} className={`${inputCls} resize-none`} maxLength={180} value={draft.subtitle || ""} onChange={(e) => set("subtitle", e.target.value)} />
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label htmlFor="hs-cta" className={labelCls}>Button text</label>
                      <input id="hs-cta" className={inputCls} maxLength={40} value={draft.ctaLabel || ""} onChange={(e) => set("ctaLabel", e.target.value)} placeholder="Shop now" />
                    </div>
                    <div>
                      <label htmlFor="hs-href" className={labelCls}>Link</label>
                      <input id="hs-href" className={inputCls} maxLength={300} value={draft.ctaHref || ""} onChange={(e) => set("ctaHref", e.target.value)} placeholder="/category/homemade-bouquets" aria-describedby="hs-href-hint" />
                      <p id="hs-href-hint" className="mt-1 text-[11px] text-[#736C66]">No button text? The whole banner opens this link.</p>
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label htmlFor="hs-theme" className={labelCls}>Text colour</label>
                      <select id="hs-theme" className={inputCls} value={draft.textTheme} onChange={(e) => set("textTheme", e.target.value as Draft["textTheme"])}>
                        <option value="light">Light (for darker photos)</option>
                        <option value="dark">Dark (for light photos)</option>
                      </select>
                    </div>
                    <div>
                      <label htmlFor="hs-pos" className={labelCls}>Text position</label>
                      <select id="hs-pos" className={inputCls} value={draft.textPosition} onChange={(e) => set("textPosition", e.target.value as Draft["textPosition"])}>
                        <option value="left">Left</option>
                        <option value="center">Centre</option>
                        <option value="right">Right</option>
                      </select>
                    </div>
                  </div>
                </fieldset>

                <fieldset className="space-y-4 rounded-2xl border border-stone-200 bg-white p-4">
                  <legend className="px-1 text-xs font-bold uppercase tracking-wider text-stone-500">When it shows</legend>
                  <label className="flex items-center gap-3 min-h-[40px] text-sm font-semibold text-[#0F2942]">
                    <input type="checkbox" className="w-4.5 h-4.5 accent-[#0284C7]" checked={draft.isActive} onChange={(e) => set("isActive", e.target.checked)} />
                    Switched on
                  </label>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label htmlFor="hs-start" className={labelCls}>Start (optional)</label>
                      <input id="hs-start" type="datetime-local" className={inputCls} value={toLocalInput(draft.startsAt)} onChange={(e) => set("startsAt", e.target.value ? new Date(e.target.value).toISOString() : undefined)} />
                    </div>
                    <div>
                      <label htmlFor="hs-end" className={labelCls}>End (optional)</label>
                      <input id="hs-end" type="datetime-local" className={inputCls} value={toLocalInput(draft.endsAt)} onChange={(e) => set("endsAt", e.target.value ? new Date(e.target.value).toISOString() : undefined)} />
                    </div>
                  </div>
                </fieldset>
              </section>
            </div>
          </div>
        </div>
      )}
    </AdminShell>
  );
}
