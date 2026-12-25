import fs from "fs";
import path from "path";
import crypto from "crypto";
import { AiImageJob } from "@/types";
import { getCollection } from "./db";
import { jsonWritesAllowed } from "./data-mode";
import { budgetDecision, isStaleJob, monthStart, type BudgetDecision } from "./ai-image-rules";

const JOBS_FILE = path.join(process.cwd(), "src", "data", "ai-image-jobs.json");
const SETTINGS_FILE = path.join(process.cwd(), "src", "data", "ai-studio-settings.json");

function readJson<T>(file: string, fallback: T): T {
  try {
    if (!fs.existsSync(file)) return fallback;
    return JSON.parse(fs.readFileSync(file, "utf-8") || "null") ?? fallback;
  } catch {
    return fallback;
  }
}

function writeJson(file: string, data: unknown): void {
  if (!jsonWritesAllowed()) return;
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(data, null, 2), "utf-8");
}

function mapDoc(r: Record<string, any>): AiImageJob {
  return {
    id: String(r.id),
    productId: r.productId || undefined,
    productName: r.productName || undefined,
    originalImageUrl: String(r.originalImageUrl || ""),
    prompt: String(r.prompt || ""),
    stylePreset: r.stylePreset || undefined,
    generatedImageUrl: r.generatedImageUrl || undefined,
    status: r.status || "pending",
    openaiModel: r.openaiModel || undefined,
    openaiRequestId: r.openaiRequestId || undefined,
    costUsd: r.costUsd !== undefined && r.costUsd !== null ? Number(r.costUsd) : undefined,
    usage: r.usage || undefined,
    promptVersion: r.promptVersion || undefined,
    finalPrompt: r.finalPrompt || undefined,
    outputSize: r.outputSize === "1:1" ? "1:1" : r.outputSize === "4:3" ? "4:3" : undefined,
    requestedBy: r.requestedBy || undefined,
    errorMessage: r.errorMessage || undefined,
    approvedAt: r.approvedAt || undefined,
    approvedBy: r.approvedBy || undefined,
    rejectedAt: r.rejectedAt || undefined,
    rejectedBy: r.rejectedBy || undefined,
    startedAt: r.startedAt || undefined,
    finishedAt: r.finishedAt || undefined,
    createdAt: r.createdAt || new Date().toISOString(),
    updatedAt: r.updatedAt || new Date().toISOString(),
  };
}

async function settleStale(job: AiImageJob): Promise<AiImageJob> {
  if (!isStaleJob(job)) return job;
  const updated = await updateAiJobInDb(job.id, {
    status: "failed",
    errorMessage: "Generation did not finish (the server may have restarted). Try again.",
    finishedAt: new Date().toISOString(),
  });
  return updated || job;
}

export async function getAiJobsFromDb(productId?: string): Promise<AiImageJob[]> {
  const col = await getCollection("ai_image_jobs");
  let jobs: AiImageJob[];
  if (col) {
    const filter = productId ? { productId } : {};
    const rows = await col.find(filter).sort({ createdAt: -1 }).limit(200).toArray();
    jobs = rows.map(mapDoc);
  } else {
    const all = readJson<AiImageJob[]>(JOBS_FILE, []);
    jobs = productId ? all.filter((j) => j.productId === productId) : all;
  }
  return Promise.all(jobs.map(settleStale));
}

export async function getApprovedAiImagesForProduct(productId: string): Promise<AiImageJob[]> {
  const col = await getCollection("ai_image_jobs");
  if (col) {
    const rows = await col
      .find({ productId, status: "approved", generatedImageUrl: { $exists: true, $ne: null } })
      .sort({ approvedAt: 1 })
      .toArray();
    return rows.map(mapDoc);
  }
  return readJson<AiImageJob[]>(JOBS_FILE, []).filter(
    (j) => j.productId === productId && j.status === "approved" && Boolean(j.generatedImageUrl)
  );
}

export async function getAiJobByIdFromDb(id: string): Promise<AiImageJob | null> {
  const col = await getCollection("ai_image_jobs");
  let job: AiImageJob | null;
  if (col) {
    const doc = await col.findOne({ id });
    job = doc ? mapDoc(doc) : null;
  } else {
    job = readJson<AiImageJob[]>(JOBS_FILE, []).find((j) => j.id === id) || null;
  }
  return job ? settleStale(job) : null;
}

export interface AiStudioSettings {
  monthlyBudgetUsd: number | null;
  updatedBy?: string;
  updatedAt?: string;
}

export async function getAiStudioSettings(): Promise<AiStudioSettings> {
  const col = await getCollection("ai_studio_settings");
  if (col) {
    const doc = await col.findOne({ id: 1 });
    return {
      monthlyBudgetUsd: doc && doc.monthlyBudgetUsd !== null && doc.monthlyBudgetUsd !== undefined ? Number(doc.monthlyBudgetUsd) : null,
      updatedBy: doc?.updatedBy || undefined,
      updatedAt: doc?.updatedAt || undefined,
    };
  }
  return readJson<AiStudioSettings>(SETTINGS_FILE, { monthlyBudgetUsd: null });
}

export async function updateAiStudioSettings(monthlyBudgetUsd: number | null, actor: string): Promise<AiStudioSettings> {
  const col = await getCollection("ai_studio_settings");
  const now = new Date().toISOString();
  if (col) {
    await col.updateOne(
      { id: 1 },
      { $set: { id: 1, monthlyBudgetUsd, updatedBy: actor, updatedAt: now } },
      { upsert: true }
    );
    return getAiStudioSettings();
  }
  const next: AiStudioSettings = { monthlyBudgetUsd, updatedBy: actor, updatedAt: now };
  writeJson(SETTINGS_FILE, next);
  return next;
}

export interface AiMonthUsage {
  spentUsd: number;
  generatedThisMonth: number;
  inFlight: number;
  reservePerJobUsd: number;
  budgetUsd: number | null;
}

export async function getAiMonthUsage(): Promise<AiMonthUsage> {
  const settings = await getAiStudioSettings();
  const since = monthStart();
  const col = await getCollection("ai_image_jobs");
  const all = col
    ? (await col.find({}).sort({ createdAt: -1 }).limit(500).toArray()).map(mapDoc)
    : readJson<AiImageJob[]>(JOBS_FILE, []);

  const month = all.filter((j) => Date.parse(j.createdAt) >= since.getTime());
  const costed = all.filter((j) => typeof j.costUsd === "number").slice(0, 20);
  return {
    spentUsd: month.reduce((s, j) => s + (j.costUsd || 0), 0),
    generatedThisMonth: month.filter((j) => typeof j.costUsd === "number").length,
    inFlight: all.filter((j) => (j.status === "queued" || j.status === "generating") && !isStaleJob(j)).length,
    reservePerJobUsd: costed.reduce((m, j) => Math.max(m, j.costUsd || 0), 0),
    budgetUsd: settings.monthlyBudgetUsd,
  };
}

export type NewAiJob = Pick<
  AiImageJob,
  "productId" | "productName" | "originalImageUrl" | "prompt" | "stylePreset" | "openaiModel" | "promptVersion" | "finalPrompt" | "outputSize" | "requestedBy"
>;

export type ReserveResult = { ok: true; job: AiImageJob } | { ok: false; decision: Exclude<BudgetDecision, { allowed: true }> };

export async function reserveAiJob(input: NewAiJob): Promise<ReserveResult> {
  const now = new Date().toISOString();
  const job: AiImageJob = { ...input, id: `ai-${Date.now()}-${crypto.randomBytes(3).toString("hex")}`, status: "queued", createdAt: now, updatedAt: now };

  const usage = await getAiMonthUsage();
  const decision = budgetDecision({
    budgetUsd: usage.budgetUsd,
    spentUsd: usage.spentUsd,
    inFlight: usage.inFlight,
    reservePerJobUsd: usage.reservePerJobUsd,
  });
  if (!decision.allowed) return { ok: false, decision };

  const col = await getCollection("ai_image_jobs");
  if (col) {
    await col.insertOne({ ...job });
    return { ok: true, job };
  }

  const list = readJson<AiImageJob[]>(JOBS_FILE, []);
  writeJson(JOBS_FILE, [job, ...list]);
  return { ok: true, job };
}

export async function updateAiJobInDb(
  id: string,
  updates: Partial<AiImageJob>,
  expectStatus?: AiImageJob["status"][]
): Promise<AiImageJob | null> {
  const col = await getCollection("ai_image_jobs");
  if (col) {
    const filter: Record<string, any> = { id };
    if (expectStatus?.length) {
      filter.status = { $in: expectStatus };
    }
    const updated = await col.findOneAndUpdate(
      filter,
      { $set: { ...updates, updatedAt: new Date().toISOString() } },
      { returnDocument: "after" }
    );
    return updated ? mapDoc(updated) : null;
  }

  const list = readJson<AiImageJob[]>(JOBS_FILE, []);
  const idx = list.findIndex((j) => j.id === id);
  if (idx < 0) return null;
  if (expectStatus?.length && !expectStatus.includes(list[idx].status)) return null;
  const updated: AiImageJob = { ...list[idx], ...updates, updatedAt: new Date().toISOString() };
  list[idx] = updated;
  writeJson(JOBS_FILE, list);
  return updated;
}

export async function deleteAiJobFromDb(id: string): Promise<boolean> {
  const col = await getCollection("ai_image_jobs");
  if (col) {
    const res = await col.deleteOne({ id, status: { $nin: ["approved", "queued", "generating"] } });
    return res.deletedCount > 0;
  }
  const list = readJson<AiImageJob[]>(JOBS_FILE, []);
  const next = list.filter((j) => !(j.id === id && !["approved", "queued", "generating"].includes(j.status)));
  writeJson(JOBS_FILE, next);
  return next.length !== list.length;
}
