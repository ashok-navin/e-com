/**
 * Database integration tests for the AI Studio store (Phase 4).
 * Runs only when TEST_DATABASE_URL points at a disposable PostgreSQL database with the migrations
 * applied (npm run db:migrate). Skipped otherwise. Makes no OpenAI calls.
 *
 *   TEST_DATABASE_URL=postgres://user:pass@127.0.0.1:5433/postgres npx vitest run src/__tests__/ai-studio.db.test.ts
 */
import { beforeAll, beforeEach, describe, expect, it } from "vitest";

const URL = process.env.TEST_DATABASE_URL;
const d = URL ? describe : describe.skip;

d("AI Studio store on PostgreSQL", () => {
  let store: typeof import("../lib/ai-studio-store");
  let pool: NonNullable<ReturnType<typeof import("../lib/db").getDbPool>>;

  const input = {
    originalImageUrl: "/uploads/ai-originals/test.png",
    prompt: "",
    stylePreset: "clean-studio",
    openaiModel: "gpt-image-1",
    promptVersion: "test",
    finalPrompt: "test prompt",
    outputSize: "4:3" as const,
    requestedBy: "tester@example.test",
  };

  beforeAll(async () => {
    process.env.DATABASE_URL = URL;
    store = await import("../lib/ai-studio-store");
    pool = (await import("../lib/db")).getDbPool()!;
  });

  beforeEach(async () => {
    await pool.query("DELETE FROM ai_image_jobs WHERE requested_by = 'tester@example.test'");
    await pool.query("DELETE FROM ai_image_jobs WHERE created_at >= date_trunc('month', now())");
  });

  it("refuses every job while no budget is set", async () => {
    await store.updateAiStudioSettings(null, "tester@example.test");
    const r = await store.reserveAiJob(input);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.decision.code).toBe("BUDGET_NOT_SET");
  });

  it("lets only as many parallel jobs through as the budget covers", async () => {
    await store.updateAiStudioSettings(1, "tester@example.test");
    // History: one finished job this month that cost $0.30 (also sets the per-job reserve)
    await pool.query(
      "INSERT INTO ai_image_jobs (id, original_image_url, prompt, status, cost_usd, requested_by) VALUES ('ai-hist', '/x.png', '', 'generated', 0.30, 'tester@example.test')"
    );
    // 0.30 spent; each new job reserves 0.30 → only 2 more fit under $1.00 (0.30 + 0.30×3 = 1.20 > 1)
    const results = await Promise.all([1, 2, 3, 4, 5].map(() => store.reserveAiJob(input)));
    expect(results.filter((r) => r.ok)).toHaveLength(2);
    expect(results.filter((r) => !r.ok).every((r) => !r.ok && r.decision.code === "BUDGET_REACHED")).toBe(true);
  });

  it("approves a draft only once (compare-and-set)", async () => {
    await store.updateAiStudioSettings(5, "tester@example.test");
    const r = await store.reserveAiJob(input);
    if (!r.ok) throw new Error("reserve failed");
    await store.updateAiJobInDb(r.job.id, { status: "generated", generatedImageUrl: "/uploads/ai-generated/t.webp", costUsd: 0.2 });
    const attempts = await Promise.all(
      [1, 2, 3].map((n) => store.updateAiJobInDb(r.job.id, { status: "approved", approvedBy: `a${n}` }, ["generated"]))
    );
    expect(attempts.filter(Boolean)).toHaveLength(1);
    const job = await store.getAiJobByIdFromDb(r.job.id);
    expect(job?.status).toBe("approved");
    expect(job?.costUsd).toBe(0.2);
    expect(job?.promptVersion).toBe("test");
    expect(job?.requestedBy).toBe("tester@example.test");
  });

  it("keeps approved and running jobs from being deleted", async () => {
    await store.updateAiStudioSettings(5, "tester@example.test");
    const r = await store.reserveAiJob(input);
    if (!r.ok) throw new Error("reserve failed");
    expect(await store.deleteAiJobFromDb(r.job.id)).toBe(false); // queued
    await store.updateAiJobInDb(r.job.id, { status: "approved" });
    expect(await store.deleteAiJobFromDb(r.job.id)).toBe(false);
    await store.updateAiJobInDb(r.job.id, { status: "rejected" });
    expect(await store.deleteAiJobFromDb(r.job.id)).toBe(true);
  });

  it("reports a job whose worker died as failed", async () => {
    await pool.query(
      "INSERT INTO ai_image_jobs (id, original_image_url, prompt, status, started_at, requested_by) VALUES ('ai-dead', '/x.png', '', 'generating', now() - interval '10 minutes', 'tester@example.test')"
    );
    const job = await store.getAiJobByIdFromDb("ai-dead");
    expect(job?.status).toBe("failed");
    const usage = await store.getAiMonthUsage();
    expect(usage.inFlight).toBe(0);
  });

  it("stores token usage as JSON and sums cost for the month", async () => {
    await store.updateAiStudioSettings(5, "tester@example.test");
    const r = await store.reserveAiJob(input);
    if (!r.ok) throw new Error("reserve failed");
    await store.updateAiJobInDb(r.job.id, { status: "generated", costUsd: 0.1234, usage: { input_tokens: 10, output_tokens: 20 } });
    const job = await store.getAiJobByIdFromDb(r.job.id);
    expect(job?.usage).toMatchObject({ output_tokens: 20 });
    const usage = await store.getAiMonthUsage();
    expect(usage.spentUsd).toBeCloseTo(0.1234, 4);
    expect(usage.budgetUsd).toBe(5);
  });
});
