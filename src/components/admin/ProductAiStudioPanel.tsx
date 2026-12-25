"use client";

import React, { useState, useEffect, useCallback, useRef } from "react";
import { AiImageJob } from "@/types";
import {
  Wand2,
  Upload,
  CheckCircle,
  XCircle,
  Clock,
  RefreshCw,
  Loader2,
  Sparkles,
  Trash2,
  Image as ImageIcon,
  RotateCcw,
} from "lucide-react";
import Link from "next/link";
import { Button } from "@/components/ui/Button";
import { StatusRow, type StatusTone } from "@/components/ui/Feedback";
import { AiGeneratingIllustration } from "@/components/illustrations";

interface StylePreset {
  id: string;
  label: string;
  description: string;
}

interface ProductAiStudioPanelProps {
  productId?: string;
  productName: string;
  categoryName?: string;
  currentImages: { url: string; preview?: string }[];
  /** Called with an approved image URL; the form appends it to the end of the gallery */
  onApproveImage: (url: string) => void;
}

type JobAction = "approve" | "reject" | "delete";

interface StudioUsage {
  spentUsd: number;
  generatedThisMonth: number;
  inFlight: number;
  budgetUsd: number | null;
}
interface StudioPermissions {
  generate: boolean;
  approve: boolean;
  manageBudget: boolean;
}

const usd = (n: number) => `$${n.toFixed(n > 0 && n < 0.1 ? 3 : 2)}`;

/** How long the panel waits for a running job before telling the admin to check back later */
const POLL_GIVE_UP_MS = 4 * 60_000;

/** Reads a JSON body without throwing on empty/HTML error pages. */
async function readJson(res: Response): Promise<Record<string, unknown>> {
  try {
    return (await res.json()) as Record<string, unknown>;
  } catch {
    return {};
  }
}

function errorText(data: Record<string, unknown>, fallback: string): string {
  const msg = data.error ?? data.message;
  return typeof msg === "string" && msg.trim() ? msg : fallback;
}

export const ProductAiStudioPanel: React.FC<ProductAiStudioPanelProps> = ({
  productId,
  productName,
  currentImages,
  onApproveImage,
}) => {
  const [jobs, setJobs] = useState<AiImageJob[]>([]);
  const [presets, setPresets] = useState<StylePreset[]>([]);
  const [serviceStatus, setServiceStatus] = useState<{
    configured: boolean;
    model: string;
    mode: "live" | "provision";
  } | null>(null);
  const [studioLoadError, setStudioLoadError] = useState(false);
  const [usage, setUsage] = useState<StudioUsage | null>(null);
  const [permissions, setPermissions] = useState<StudioPermissions | null>(null);
  /** The job currently being generated in the background (polled until it finishes) */
  const [activeJobId, setActiveJobId] = useState<string | null>(null);

  const [originalImageUrl, setOriginalImageUrl] = useState("");
  const [stylePreset, setStylePreset] = useState("clean-studio");
  const [outputSize, setOutputSize] = useState<"4:3" | "1:1">("4:3");
  const [prompt, setPrompt] = useState("");
  const [sessionJobIds, setSessionJobIds] = useState<string[]>([]);

  const [uploading, setUploading] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const generateStartRef = useRef<number>(0);
  /** The last generate request, so Retry repeats exactly that request */
  const [failedGenerate, setFailedGenerate] = useState<{ job?: AiImageJob; message: string } | null>(null);
  const [pending, setPending] = useState<Record<string, JobAction>>({});
  const [statusMessage, setStatusMessage] = useState<{
    type: "info" | "error" | "success";
    title: string;
    text?: string;
  } | null>(null);

  const loadStudio = useCallback(async () => {
    try {
      const url = productId
        ? `/api/admin/ai-studio?productId=${encodeURIComponent(productId)}`
        : "/api/admin/ai-studio";
      const res = await fetch(url);
      const data = await readJson(res);
      if (res.ok && data.success) {
        setJobs((data.jobs as AiImageJob[]) || []);
        setPresets((data.presets as StylePreset[]) || []);
        setServiceStatus((data.serviceStatus as typeof serviceStatus) || null);
        setUsage((data.usage as StudioUsage) || null);
        setPermissions((data.permissions as StudioPermissions) || null);
        setStudioLoadError(false);
      } else {
        setStudioLoadError(true);
      }
    } catch {
      setStudioLoadError(true);
    }
  }, [productId]);

  useEffect(() => {
    loadStudio();
  }, [loadStudio]);

  // Real elapsed-time counter while a generation request is in flight (clock-based, no percentages)
  useEffect(() => {
    if (!generating) return;
    const tick = () => setElapsed(Math.floor((Date.now() - generateStartRef.current) / 1000));
    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, [generating]);

  // Auto-select first product photo as source if none chosen yet
  useEffect(() => {
    if (!originalImageUrl && currentImages.length > 0) {
      const valid = currentImages.find((img) => img.url && !img.url.startsWith("blob:"));
      if (valid) setOriginalImageUrl(valid.url);
    }
  }, [currentImages, originalImageUrl]);

  const relevantJobs = jobs.filter((j) => {
    if (productId && j.productId === productId) return true;
    if (sessionJobIds.includes(j.id)) return true;
    if (productName.trim() && j.productName?.toLowerCase() === productName.trim().toLowerCase()) {
      return true;
    }
    return false;
  });

  const handleUploadSource = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    setStatusMessage(null);
    try {
      const fd = new FormData();
      fd.append("file", file);
      if (productId) fd.append("productId", productId);
      if (productName.trim()) fd.append("productName", productName.trim());

      const res = await fetch("/api/admin/ai-studio/upload", { method: "POST", body: fd });
      const data = await readJson(res);
      if (res.ok && data.success && typeof data.url === "string") {
        setOriginalImageUrl(data.url);
        setStatusMessage({
          type: "success",
          title: "Source photo uploaded",
          text: "Select a studio style and generate below.",
        });
      } else {
        setStatusMessage({ type: "error", title: "Upload failed", text: errorText(data, "The photo could not be uploaded.") });
      }
    } catch {
      setStatusMessage({ type: "error", title: "Upload failed", text: "Network error. Check your connection and try again." });
    } finally {
      setUploading(false);
      e.target.value = "";
    }
  };

  const handleGenerate = async (regenerateJob?: AiImageJob) => {
    if (generating) return;
    const sourceUrl = regenerateJob?.originalImageUrl || originalImageUrl;
    if (!sourceUrl) {
      setStatusMessage({ type: "error", title: "No source photo", text: "Upload or pick an original product photo first." });
      return;
    }

    generateStartRef.current = Date.now();
    setElapsed(0);
    setGenerating(true);
    setStatusMessage(null);
    setFailedGenerate(null);

    // "Regenerate" sends only the job id: the server reuses that job's photo, style and wording
    const body = regenerateJob
      ? { jobId: regenerateJob.id }
      : {
          originalImageUrl: sourceUrl,
          stylePreset,
          prompt: prompt.trim(),
          outputSize,
          productId: productId || undefined,
          productName: productName.trim() || undefined,
        };

    try {
      const res = await fetch("/api/admin/ai-studio/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = await readJson(res);
      const job = data.job as AiImageJob | undefined;
      if (res.status === 202 && data.success && job?.id) {
        setSessionJobIds((prev) => (prev.includes(job.id) ? prev : [job.id, ...prev]));
        setJobs((prev) => [job, ...prev.filter((j) => j.id !== job.id)]);
        setActiveJobId(job.id); // keeps "generating" on until the poll sees it finish
        return;
      }
      setGenerating(false);
      if (data.mode === "provision") {
        setStatusMessage({ type: "info", title: "AI generation is not set up", text: errorText(data, "OPENAI_API_KEY is missing on the server.") });
      } else if (data.errorCode === "BUDGET_NOT_SET" || data.errorCode === "BUDGET_REACHED") {
        setStatusMessage({ type: "error", title: "Monthly AI budget", text: errorText(data, "The AI budget does not allow another image.") });
        loadStudio();
      } else {
        setFailedGenerate({ job: regenerateJob, message: errorText(data, "The image could not be generated.") });
      }
    } catch {
      setGenerating(false);
      setFailedGenerate({ job: regenerateJob, message: "Network error: the request did not reach the server. Check your connection and try again." });
    }
  };

  // Poll the running job until it is generated or failed (generation runs on the server in the background)
  useEffect(() => {
    if (!activeJobId) return;
    let cancelled = false;
    let timer = 0;
    const startedAt = Date.now();
    const stop = () => {
      setActiveJobId(null);
      setGenerating(false);
      loadStudio();
    };
    const poll = async () => {
      try {
        const res = await fetch(`/api/admin/ai-studio?id=${encodeURIComponent(activeJobId)}`, { cache: "no-store" });
        const data = await readJson(res);
        if (cancelled) return;
        const job = data.job as AiImageJob | undefined;
        if (res.ok && job) {
          setJobs((prev) => prev.map((j) => (j.id === job.id ? job : j)));
          if (job.status === "generated") {
            setStatusMessage({ type: "success", title: "AI draft ready", text: "Compare it with the original below before approving." });
            return stop();
          }
          if (job.status === "failed" || job.status === "rejected") {
            setFailedGenerate({ job, message: job.errorMessage || "The image could not be generated." });
            return stop();
          }
        } else if (res.status === 404) {
          setFailedGenerate({ message: "This draft no longer exists." });
          return stop();
        }
      } catch {
        // A dropped poll is not a failed job; keep checking
      }
      if (cancelled) return;
      if (Date.now() - startedAt > POLL_GIVE_UP_MS) {
        setStatusMessage({
          type: "info",
          title: "Still generating",
          text: "This is taking longer than usual. The draft will appear below when it finishes; check back in a minute.",
        });
        return stop();
      }
      timer = window.setTimeout(poll, 2500);
    };
    timer = window.setTimeout(poll, 2000);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [activeJobId, loadStudio]);

  const runJobAction = async (jobId: string, action: JobAction, fn: () => Promise<void>) => {
    if (pending[jobId]) return; // one action per job at a time (prevents double-approval)
    setPending((p) => ({ ...p, [jobId]: action }));
    try {
      await fn();
    } catch {
      setStatusMessage({ type: "error", title: "Network error", text: "The request did not complete. Try again." });
    } finally {
      setPending((p) => {
        const next = { ...p };
        delete next[jobId];
        return next;
      });
    }
  };

  const handleApprove = (job: AiImageJob) =>
    runJobAction(job.id, "approve", async () => {
      const res = await fetch("/api/admin/ai-studio/approve", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ jobId: job.id, productId: job.productId || productId || undefined }),
      });
      const data = await readJson(res);
      if (res.ok && data.success && job.generatedImageUrl) {
        onApproveImage(job.generatedImageUrl);
        setStatusMessage({
          type: "success",
          title: "Approved and added to the gallery",
          text: data.addedToGallery
            ? "The original photo stays the main image."
            : "Save the product to keep it. The original photo stays the main image.",
        });
      } else {
        setStatusMessage({ type: "error", title: "Could not approve image", text: errorText(data, "Try again.") });
      }
      await loadStudio();
    });

  const handleReject = (job: AiImageJob) =>
    runJobAction(job.id, "reject", async () => {
      const res = await fetch("/api/admin/ai-studio/reject", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ jobId: job.id }),
      });
      const data = await readJson(res);
      if (res.ok && data.success) {
        setStatusMessage({ type: "info", title: "Draft rejected", text: "It will not be attached to the product." });
        await loadStudio();
      } else {
        setStatusMessage({ type: "error", title: "Could not reject draft", text: errorText(data, "Try again.") });
      }
    });

  const handleDelete = (id: string) => {
    if (!window.confirm("Delete this AI draft? This cannot be undone.")) return;
    return runJobAction(id, "delete", async () => {
      const res = await fetch(`/api/admin/ai-studio?id=${encodeURIComponent(id)}`, { method: "DELETE" });
      const data = await readJson(res);
      if (res.ok && data.success && data.deleted !== false) {
        setJobs((prev) => prev.filter((j) => j.id !== id));
        setStatusMessage({ type: "info", title: "Draft deleted" });
      } else {
        setStatusMessage({ type: "error", title: "Could not delete draft", text: errorText(data, "Try again.") });
      }
    });
  };

  const notConfigured = serviceStatus !== null && !serviceStatus.configured;
  const budgetMissing = Boolean(serviceStatus?.configured && usage && usage.budgetUsd === null);
  const canGenerate = permissions?.generate !== false && !notConfigured && !budgetMissing;
  const canApprove = permissions?.approve === true;
  const presetLabel = (id?: string) => presets.find((p) => p.id === id)?.label || id || "Studio style";
  const STATUS_LABEL: Record<string, string> = {
    queued: "Queued",
    generating: "Generating",
    generated: "Awaiting approval",
    approved: "Approved",
    rejected: "Rejected",
    failed: "Failed",
    pending: "Not generated",
  };
  const statusTone: Record<"info" | "error" | "success", StatusTone> = { info: "info", error: "error", success: "success" };

  return (
    <div id="ai-studio" className="mt-5 pt-5 border-t border-stone-200 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#86660F]">
            <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Integrated AI Product Studio</span>
          </div>
          <h3 className="text-sm font-bold text-[#0F2942]">
            Generate Studio &amp; Lifestyle Visuals Right Here Before Saving
          </h3>
        </div>

        {serviceStatus && (
          <div
            className={`px-3 py-1.5 rounded-xl text-[11px] font-bold border flex items-center gap-1.5 self-start sm:self-auto ${
              serviceStatus.configured
                ? "bg-emerald-50 text-emerald-800 border-emerald-200"
                : "bg-[#F0F9FF] text-[#86660F] border-[#38BDF8]/40"
            }`}
          >
            <span
              aria-hidden="true"
              className={`w-2 h-2 rounded-full ${serviceStatus.configured ? "bg-emerald-500" : "bg-[#38BDF8]"}`}
            />
            <span>
              {serviceStatus.configured
                ? `OpenAI configured (${serviceStatus.model})`
                : "Generation not configured"}
            </span>
          </div>
        )}
      </div>

      {studioLoadError && (
        <StatusRow
          tone="error"
          title={"AI Studio couldn't load"}
          action={
            <Button variant="secondary" size="sm" onClick={() => loadStudio()} icon={<RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />}>
              Retry
            </Button>
          }
        >
          Styles, drafts and the service status are unavailable until it loads. Standard uploads above still work.
        </StatusRow>
      )}

      {notConfigured && (
        <StatusRow tone="info" title="AI image generation is not enabled">
          Ask your developer to enable AI image generation for this store. Standard photo uploads above always work.
        </StatusRow>
      )}

      {budgetMissing && (
        <StatusRow tone="info" title="No monthly AI budget set">
          Generation stays off until an Owner or Admin sets a budget in{" "}
          <Link href="/admin/settings" className="font-semibold underline underline-offset-2">
            Settings
          </Link>
          .
        </StatusRow>
      )}

      {usage && serviceStatus?.configured && usage.budgetUsd !== null && (
        <p className="text-xs text-stone-600">
          AI spend this month: <span className="font-semibold text-[#0F2942]">{usd(usage.spentUsd)}</span> of {usd(usage.budgetUsd)}
          {usage.inFlight > 0 ? ` · ${usage.inFlight} in progress` : ""}
        </p>
      )}

      {permissions && !permissions.generate && (
        <StatusRow tone="info" title="View only">
          Your role can review AI drafts but not generate them.
        </StatusRow>
      )}

      {statusMessage && (
        <StatusRow tone={statusTone[statusMessage.type]} title={statusMessage.title}>
          {statusMessage.text}
        </StatusRow>
      )}

      <div className="rounded-2xl border border-[#CFE7FA] bg-[#F4FAFF]/70 p-4 sm:p-5 grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Source Image Picker */}
        <div className="lg:col-span-4 space-y-3">
          <p className="block text-xs font-bold text-[#0F2942]">1. Original Source Photo</p>
          <div className="relative aspect-[4/3] w-full rounded-xl border border-[#CFE7FA] bg-white overflow-hidden flex items-center justify-center">
            {originalImageUrl ? (
              <img src={originalImageUrl} alt="AI Studio source" className="w-full h-full object-cover" />
            ) : (
              <div className="text-center px-3 text-xs text-[#736C66] space-y-1">
                <ImageIcon className="w-6 h-6 mx-auto text-stone-300" aria-hidden="true" />
                <p>No source selected yet</p>
              </div>
            )}
          </div>

          {currentImages.filter((i) => !i.url.startsWith("blob:")).length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {currentImages
                .filter((i) => i.url && !i.url.startsWith("blob:"))
                .map((img, idx) => (
                  <button
                    key={`${img.url}-${idx}`}
                    type="button"
                    onClick={() => setOriginalImageUrl(img.url)}
                    aria-pressed={originalImageUrl === img.url}
                    aria-label={`Use product photo ${idx + 1} as AI source`}
                    className={`w-14 h-11 rounded-lg overflow-hidden border-2 cursor-pointer transition-[border-color,opacity] duration-fast ${
                      originalImageUrl === img.url
                        ? "border-[#0284C7] ring-1 ring-[#0284C7]"
                        : "border-stone-200 opacity-75 hover:opacity-100"
                    }`}
                    title="Use as AI source"
                  >
                    <img src={img.url} alt="" className="w-full h-full object-cover" />
                  </button>
                ))}
            </div>
          )}

          <label
            className={`inline-flex items-center gap-2 min-h-[44px] px-3.5 py-2 rounded-xl border border-[#CFE7FA] bg-white hover:bg-[#E8F4FD] text-xs font-semibold text-[#0F2942] w-full justify-center ${
              uploading ? "cursor-wait opacity-70" : "cursor-pointer"
            }`}
          >
            {uploading ? (
              <Loader2 className="w-3.5 h-3.5 text-[#0284C7] animate-spin motion-status" aria-hidden="true" />
            ) : (
              <Upload className="w-3.5 h-3.5 text-[#0284C7]" aria-hidden="true" />
            )}
            <span aria-live="polite">{uploading ? "Uploading…" : "Upload Source for AI"}</span>
            <input type="file" accept="image/*" onChange={handleUploadSource} className="sr-only" disabled={uploading} />
          </label>
        </div>

        {/* Presets & Size */}
        <div className="lg:col-span-8 space-y-3.5">
          <div>
            <p className="block text-xs font-bold text-[#0F2942] mb-1.5">2. Target Storefront Size</p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setOutputSize("4:3")}
                aria-pressed={outputSize === "4:3"}
                className={`min-h-[44px] px-3 py-2 rounded-xl border text-left text-xs transition-colors cursor-pointer ${
                  outputSize === "4:3"
                    ? "border-[#0284C7] bg-white font-bold text-[#0F2942] shadow-2xs"
                    : "border-[#CFE7FA] bg-white/60 text-stone-600"
                }`}
              >
                4:3 Product Card &amp; Gallery (1000×750) — Recommended
              </button>
              <button
                type="button"
                onClick={() => setOutputSize("1:1")}
                aria-pressed={outputSize === "1:1"}
                className={`min-h-[44px] px-3 py-2 rounded-xl border text-left text-xs transition-colors cursor-pointer ${
                  outputSize === "1:1"
                    ? "border-[#0284C7] bg-white font-bold text-[#0F2942] shadow-2xs"
                    : "border-[#CFE7FA] bg-white/60 text-stone-600"
                }`}
              >
                1:1 Square Studio Format (1000×1000)
              </button>
            </div>
          </div>

          <div>
            <p className="block text-xs font-bold text-[#0F2942] mb-1.5">3. Visual Style Preset</p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {presets.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => setStylePreset(preset.id)}
                  aria-pressed={stylePreset === preset.id}
                  className={`p-2.5 rounded-xl border text-left transition-colors cursor-pointer ${
                    stylePreset === preset.id
                      ? "border-[#0284C7] bg-[#E0F2FE]"
                      : "border-[#CFE7FA] bg-white hover:border-[#38BDF8]"
                  }`}
                >
                  <p className="text-xs font-bold text-[#0F2942]">{preset.label}</p>
                  <p className="text-[11px] text-[#66584E] line-clamp-1 mt-0.5">{preset.description}</p>
                </button>
              ))}
            </div>
          </div>

          <div>
            <label htmlFor="ai-studio-prompt" className="block text-xs font-bold text-[#0F2942] mb-1">
              4. Custom Art Direction (Optional)
            </label>
            <input
              id="ai-studio-prompt"
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              maxLength={300}
              aria-describedby="ai-studio-prompt-help"
              placeholder="e.g. a little closer, softer shadow"
              className="w-full min-h-[44px] px-3.5 py-2 text-xs rounded-xl border border-[#CFE7FA] bg-white text-[#0F2942]"
            />
            <p id="ai-studio-prompt-help" className="text-[11px] text-stone-500 mt-1">
              Text, logos, badges and claims are never added to images, whatever is typed here.
            </p>
          </div>

          <Button
            variant="dark"
            size="md"
            disabled={!canGenerate}
            onClick={() => handleGenerate()}
            state={generating ? "loading" : "idle"}
            loadingLabel="Generating…"
            icon={<Wand2 className="w-4 h-4 text-[#E8D399]" aria-hidden="true" />}
          >
            Generate AI Product Visual
          </Button>
        </div>
      </div>

      {/* Generation progress: honest phase + real elapsed time only */}
      {generating && (
        <div className="flex flex-col sm:flex-row items-center gap-4 rounded-2xl border border-[#CFE7FA] bg-white p-4">
          <AiGeneratingIllustration working size="sm" />
          <StatusRow tone="processing" title="Generating with OpenAI. This usually takes under a minute." className="flex-1 w-full">
            <span className="tabular-nums">Elapsed: {elapsed}s.</span> You can keep editing the product meanwhile.
          </StatusRow>
        </div>
      )}

      {!generating && failedGenerate && (
        <StatusRow
          tone="error"
          title="Generation failed"
          action={
            <Button
              variant="secondary"
              size="sm"
              onClick={() => handleGenerate(failedGenerate.job)}
              disabled={!canGenerate}
              icon={<RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />}
            >
              Retry
            </Button>
          }
        >
          {failedGenerate.message}
        </StatusRow>
      )}

      {/* Inline Draft & Approval Queue */}
      {relevantJobs.length > 0 && (
        <div className="space-y-3">
          <p className="text-xs font-bold uppercase tracking-wider text-stone-600">
            Generated Visuals for This Product ({relevantJobs.length})
          </p>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {relevantJobs.map((job) => {
              const busy = pending[job.id];
              const locked = Boolean(busy) || generating;
              return (
                <div
                  key={job.id}
                  aria-busy={Boolean(busy) || undefined}
                  className={`rounded-xl border border-[#CFE7FA] bg-white p-3.5 space-y-3 transition-opacity duration-base ${
                    job.status === "rejected" ? "opacity-70" : ""
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="min-w-0">
                      <span className="block text-xs font-bold text-[#0F2942] truncate">{presetLabel(job.stylePreset)}</span>
                      <span className="block text-[10px] text-stone-500 truncate">
                        {[
                          job.openaiModel,
                          typeof job.costUsd === "number" ? usd(job.costUsd) : null,
                          job.requestedBy ? `by ${job.requestedBy}` : null,
                        ]
                          .filter(Boolean)
                          .join(" · ")}
                      </span>
                    </span>
                    <span
                      className={`shrink-0 inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold transition-colors duration-fast ${
                        job.status === "approved"
                          ? "bg-[#EEF5EF] text-[#2F6B3A]"
                          : job.status === "rejected" || job.status === "failed"
                          ? "bg-[#E0F2FE] text-[#0369A1]"
                          : "bg-[#F0F9FF] text-[#7A5F14]"
                      }`}
                    >
                      {(job.status === "queued" || job.status === "generating") && (
                        <Loader2 className="w-3 h-3 animate-spin motion-status" aria-hidden="true" />
                      )}
                      {STATUS_LABEL[job.status] || job.status}
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-2.5">
                    <figure className="space-y-1">
                      <div className="aspect-[4/3] rounded-lg border border-[#CFE7FA] overflow-hidden bg-[#F4FAFF]">
                        <img src={job.originalImageUrl} alt="Original" className="w-full h-full object-cover" />
                      </div>
                      <figcaption className="text-[10px] font-semibold text-stone-500">Original</figcaption>
                    </figure>
                    <figure className="space-y-1">
                      <div className="aspect-[4/3] rounded-lg border border-[#CFE7FA] overflow-hidden bg-[#F4FAFF] flex items-center justify-center">
                        {job.generatedImageUrl ? (
                          <img src={job.generatedImageUrl} alt="AI draft" className="w-full h-full object-cover animate-enter" />
                        ) : (
                          <p className="text-[10px] text-center text-[#66584E] px-2">
                            {job.status === "queued" || job.status === "generating"
                              ? "Generating…"
                              : job.errorMessage || "No image generated yet"}
                          </p>
                        )}
                      </div>
                      <figcaption className="text-[10px] font-semibold text-stone-500">AI draft</figcaption>
                    </figure>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-1.5 pt-2 border-t border-stone-100">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {job.status === "generated" && canApprove && (
                        <button
                          type="button"
                          onClick={() => handleApprove(job)}
                          disabled={locked}
                          aria-busy={busy === "approve" || undefined}
                          className="inline-flex items-center gap-1 min-h-[36px] px-2.5 py-1 rounded-lg bg-[#0F766E] text-white text-[11px] font-semibold cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                        >
                          {busy === "approve" ? (
                            <Loader2 className="w-3 h-3 animate-spin motion-status" aria-hidden="true" />
                          ) : (
                            <CheckCircle className="w-3 h-3" aria-hidden="true" />
                          )}
                          <span>{busy === "approve" ? "Approving…" : "Approve & add to gallery"}</span>
                        </button>
                      )}
                      {job.status === "generated" && !canApprove && (
                        <span className="inline-flex items-center gap-1 text-[11px] text-stone-500">
                          <Clock className="w-3 h-3" aria-hidden="true" /> Waiting for an Owner, Admin or Manager to approve
                        </span>
                      )}
                      {canGenerate && job.status !== "queued" && job.status !== "generating" && (
                        <button
                          type="button"
                          onClick={() => handleGenerate(job)}
                          disabled={locked}
                          className="inline-flex items-center gap-1 min-h-[36px] px-2.5 py-1 rounded-lg border border-[#CFE7FA] text-[#0F2942] text-[11px] font-semibold cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                        >
                          <RefreshCw className="w-3 h-3" aria-hidden="true" />
                          <span>Regenerate</span>
                        </button>
                      )}
                      {canApprove && (job.status === "generated" || job.status === "failed") && (
                        <button
                          type="button"
                          onClick={() => handleReject(job)}
                          disabled={locked}
                          aria-busy={busy === "reject" || undefined}
                          className="inline-flex items-center gap-1 min-h-[36px] px-2 py-1 rounded-lg border border-red-200 text-red-600 text-[11px] font-semibold cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                        >
                          {busy === "reject" ? (
                            <Loader2 className="w-3 h-3 animate-spin motion-status" aria-hidden="true" />
                          ) : (
                            <XCircle className="w-3 h-3" aria-hidden="true" />
                          )}
                          <span>{busy === "reject" ? "Rejecting…" : "Reject"}</span>
                        </button>
                      )}
                    </div>
                    {permissions?.generate !== false && !["approved", "queued", "generating"].includes(job.status) && (
                      <button
                        type="button"
                        onClick={() => handleDelete(job.id)}
                        disabled={locked}
                        aria-label="Delete this AI draft"
                        className="w-11 h-11 flex items-center justify-center rounded-lg text-[#736C66] hover:text-red-600 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                        title="Delete"
                      >
                        {busy === "delete" ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin motion-status" aria-hidden="true" />
                        ) : (
                          <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                        )}
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
