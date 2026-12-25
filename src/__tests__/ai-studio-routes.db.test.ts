/**
 * AI Studio API routes against PostgreSQL (Phase 4). The background generation is mocked, so no
 * request ever reaches OpenAI; OPENAI_API_KEY is a dummy value that is never sent anywhere.
 *
 *   TEST_DATABASE_URL=postgres://user:pass@127.0.0.1:5433/postgres npx vitest run src/__tests__/ai-studio-routes.db.test.ts
 */
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const runs: string[] = [];
vi.mock("next/server", async (orig) => ({ ...(await orig<typeof import("next/server")>()), after: vi.fn() }));
vi.mock("../lib/ai-service", async (orig) => ({
  ...(await orig<typeof import("../lib/ai-service")>()),
  runAiImageJob: vi.fn(async (id: string) => {
    runs.push(id);
  }),
}));

const URL = process.env.TEST_DATABASE_URL;
const d = URL ? describe : describe.skip;

d("AI Studio routes", () => {
  let pool: NonNullable<ReturnType<typeof import("../lib/db").getDbPool>>;
  let cookie: (role: "owner" | "content_editor" | "manager") => string;
  let generate: typeof import("../app/api/admin/ai-studio/generate/route").POST;
  let approve: typeof import("../app/api/admin/ai-studio/approve/route").PUT;
  let products: typeof import("../app/api/products/route").PUT;
  let store: typeof import("../lib/ai-studio-store");

  const req = (url: string, method: string, body: unknown, role: "owner" | "content_editor" | "manager" = "owner") =>
    new NextRequest(`http://localhost${url}`, {
      method,
      headers: { "content-type": "application/json", cookie: cookie(role) },
      body: JSON.stringify(body),
    });

  beforeAll(async () => {
    process.env.DATABASE_URL = URL;
    process.env.OPENAI_API_KEY = "sk-test-dummy-never-sent-anywhere";
    process.env.OPENAI_IMAGE_MODEL = "gpt-image-1";
    // The hourly generation limit is stored in the database; give the tests their own generous limit
    process.env.AI_STUDIO_RATE_LIMIT_PER_HOUR = "1000";
    pool = (await import("../lib/db")).getDbPool()!;
    const session = await import("../lib/session");
    cookie = (role) => `${session.ADMIN_COOKIE}=${session.createToken("admin", `${role}-1`, `${role}@example.test`, role)}`;
    generate = (await import("../app/api/admin/ai-studio/generate/route")).POST;
    approve = (await import("../app/api/admin/ai-studio/approve/route")).PUT;
    products = (await import("../app/api/products/route")).PUT;
    store = await import("../lib/ai-studio-store");
    await pool.query("DELETE FROM products WHERE id = 'ai-test-prod'");
    await pool.query(
      `INSERT INTO products (id, slug, name, price, image, images) VALUES ('ai-test-prod', 'ai-test-prod', 'Neem Comb (test)', 100, '/images/drbeepys/cat-wooden-crafts.jpg', '["/images/drbeepys/cat-wooden-crafts.jpg"]'::jsonb)`
    );
  });

  beforeEach(async () => {
    runs.length = 0;
    await pool.query("DELETE FROM rate_limit_hits WHERE bucket LIKE '%ai-studio-generate%'");
    await pool.query("DELETE FROM ai_image_jobs WHERE product_id = 'ai-test-prod' OR requested_by LIKE '%@example.test'");
    await store.updateAiStudioSettings(5, "owner@example.test");
  });

  const goodBody = { originalImageUrl: "/images/drbeepys/cat-wooden-crafts.jpg", stylePreset: "clean-studio", productId: "ai-test-prod", productName: "Neem Comb" };

  it("queues a job and returns 202 without waiting for OpenAI", async () => {
    const res = await generate(req("/api/admin/ai-studio/generate", "POST", goodBody));
    expect(res.status).toBe(202);
    const data = await res.json();
    expect(data.job.status).toBe("queued");
    expect(data.job.promptVersion).toBeTruthy();
    expect(data.job.finalPrompt).toContain("Do not add any text");
    expect(data.job.requestedBy).toBe("owner@example.test");
  });

  it("refuses a source outside the stored photos (no text-only fallback)", async () => {
    for (const originalImageUrl of ["/../src/data/store-settings.json", "https://example.com/p.png", "/uploads/ai-generated/x.webp"]) {
      const res = await generate(req("/api/admin/ai-studio/generate", "POST", { ...goodBody, originalImageUrl }));
      expect(res.status).toBe(400);
    }
    const missing = await generate(req("/api/admin/ai-studio/generate", "POST", { ...goodBody, originalImageUrl: "/uploads/does-not-exist.png" }));
    expect((await missing.json()).errorCode).toBe("SOURCE_MISSING");
    expect(runs).toHaveLength(0);
  });

  it("refuses generation with 402 when no budget is set", async () => {
    await store.updateAiStudioSettings(null, "owner@example.test");
    const res = await generate(req("/api/admin/ai-studio/generate", "POST", goodBody));
    expect(res.status).toBe(402);
    expect((await res.json()).errorCode).toBe("BUDGET_NOT_SET");
  });

  it("approves into the gallery after the original, only once", async () => {
    const res = await generate(req("/api/admin/ai-studio/generate", "POST", goodBody));
    const { job } = await res.json();
    // Simulate the background worker finishing
    await store.updateAiJobInDb(job.id, { status: "generated", generatedImageUrl: "/uploads/ai-generated/test.webp", costUsd: 0.17 });

    const first = await approve(req("/api/admin/ai-studio/approve", "PUT", { jobId: job.id }, "manager"));
    expect(first.status).toBe(200);
    const second = await approve(req("/api/admin/ai-studio/approve", "PUT", { jobId: job.id }, "manager"));
    expect(second.status).toBe(409);

    const row = await pool.query("SELECT images FROM products WHERE id = 'ai-test-prod'");
    expect(row.rows[0].images).toEqual(["/images/drbeepys/cat-wooden-crafts.jpg", "/uploads/ai-generated/test.webp"]);
  });

  it("refuses a product save that puts an AI image first", async () => {
    const res = await products(
      req("/api/products", "PUT", {
        id: "ai-test-prod",
        images: ["/uploads/ai-generated/test.webp", "/images/drbeepys/cat-wooden-crafts.jpg"],
        image: "/uploads/ai-generated/test.webp",
      })
    );
    expect(res.status).toBe(400);
    expect((await res.json()).error).toMatch(/original photo/);
  });
});
