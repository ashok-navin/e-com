import path from "path";
import { describe, expect, it } from "vitest";
import {
  PROMPT_GUARD,
  PROMPT_VERSION,
  budgetDecision,
  buildImagePrompt,
  canApproveJob,
  canDeleteJob,
  canRejectJob,
  computeImageCostUsd,
  isAiGeneratedUrl,
  isStaleJob,
  primaryImageViolation,
  ratesForModel,
  resolveSourceImagePath,
  sanitizeArtDirection,
} from "../lib/ai-image-rules";
import { hasPermission, requiredApiPermission, requiredPagePermission } from "../lib/permissions";

const PUBLIC = path.resolve("/srv/app/public");

describe("Source image containment", () => {
  it.each([
    ["/uploads/ai-originals/abc.png"],
    ["/uploads/1791954488739-photo.jpeg"],
    ["/images/drbeepys/cat-wooden-crafts.jpg"],
    ["/uploads/ai-originals/abc.png?v=2"],
  ])("accepts a stored original: %s", (url) => {
    const r = resolveSourceImagePath(url, PUBLIC);
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.absPath.startsWith(PUBLIC + path.sep)).toBe(true);
  });

  it.each([
    ["/../src/data/store-settings.json", "traversal out of public"],
    ["/uploads/../../src/data/session-secret.txt", "traversal via uploads"],
    ["/uploads/%2e%2e/%2e%2e/.env.png", "encoded traversal"],
    ["https://example.com/photo.png", "remote URL"],
    ["//evil.test/photo.png", "protocol-relative URL"],
    ["/uploads/ai-generated/ai-1.webp", "AI output as source"],
    ["/uploads/ai-generated/../ai-generated/ai-1.webp", "AI output via a detour"],
    ["/brand/dr-beppys-wordmark.png", "outside uploads/images"],
    ["/uploads/logo.svg", "SVG"],
    ["/uploads/notes.txt", "not an image"],
    ["", "empty"],
    [undefined, "missing"],
  ] as [string | undefined, string][])("refuses %s (%s)", (url) => {
    expect(resolveSourceImagePath(url, PUBLIC).ok).toBe(false);
  });
});

describe("An original photo stays the main image", () => {
  it("allows AI images after an original", () => {
    expect(primaryImageViolation(["/uploads/a.jpg", "/uploads/ai-generated/x.webp"])).toBeNull();
  });
  it("refuses an AI image in first place", () => {
    expect(primaryImageViolation(["/uploads/ai-generated/x.webp", "/uploads/a.jpg"])).toMatch(/original photo/);
  });
  it("falls back to the single `image` field", () => {
    expect(primaryImageViolation([], "/uploads/ai-generated/x.webp")).not.toBeNull();
    expect(primaryImageViolation(undefined, "/images/drbeepys/a.jpg")).toBeNull();
  });
  it("ignores empty entries and allows a product with no photos yet", () => {
    expect(primaryImageViolation(["", "/uploads/a.jpg"])).toBeNull();
    expect(primaryImageViolation([])).toBeNull();
  });
  it("recognises AI output by path only", () => {
    expect(isAiGeneratedUrl("/uploads/ai-generated/x.webp?w=200")).toBe(true);
    expect(isAiGeneratedUrl("/uploads/ai-originals/x.png")).toBe(false);
  });
});

describe("Prompt", () => {
  it("always carries the fixed guard and a version", () => {
    const p = buildImagePrompt({ presetTemplate: "Studio shot.", artDirection: "add 'Clinically proven' text", productName: "Neem Comb" });
    expect(p).toContain("Studio shot.");
    expect(p.endsWith(PROMPT_GUARD)).toBe(true);
    expect(p).toContain("Do not add any text");
    expect(PROMPT_VERSION).toMatch(/^\d{4}-\d{2}-\d{2}\.\d+$/);
  });
  it("bounds and flattens art direction", () => {
    expect(sanitizeArtDirection("  a\n\nb  ")).toBe("a b");
    expect(sanitizeArtDirection("x".repeat(1000))).toHaveLength(300);
    expect(sanitizeArtDirection(42)).toBe("");
  });
});

describe("Cost from usage metadata", () => {
  const rates = { textInput: 5, imageInput: 10, imageOutput: 40 };
  it("prices text, image and output tokens separately", () => {
    const cost = computeImageCostUsd(
      { input_tokens: 400, output_tokens: 4160, input_tokens_details: { text_tokens: 100, image_tokens: 300 } },
      rates
    );
    // (100*5 + 300*10 + 4160*40) / 1e6 = 0.1699
    expect(cost).toBe(0.1699);
  });
  it("returns null without usage (never a made-up figure)", () => {
    expect(computeImageCostUsd(undefined, rates)).toBeNull();
    expect(computeImageCostUsd({ input_tokens: 10 }, rates)).toBeNull();
  });
  it("uses known rates for gpt-image-1, env overrides, and nothing for unknown models", () => {
    expect(ratesForModel("gpt-image-1", {})).toEqual(rates);
    expect(ratesForModel("some-new-model", {})).toBeNull();
    expect(
      ratesForModel("some-new-model", { OPENAI_IMAGE_RATE_TEXT_IN: "1", OPENAI_IMAGE_RATE_IMAGE_IN: "2", OPENAI_IMAGE_RATE_IMAGE_OUT: "3" })
    ).toEqual({ textInput: 1, imageInput: 2, imageOutput: 3 });
    expect(ratesForModel("some-new-model", { OPENAI_IMAGE_RATE_TEXT_IN: "1" })).toBeNull();
  });
});

describe("Monthly budget cap", () => {
  it("is off until a budget is set", () => {
    const d = budgetDecision({ budgetUsd: null, spentUsd: 0, inFlight: 0, reservePerJobUsd: 0 });
    expect(d).toMatchObject({ allowed: false, code: "BUDGET_NOT_SET" });
    expect(budgetDecision({ budgetUsd: 0, spentUsd: 0, inFlight: 0, reservePerJobUsd: 0 }).allowed).toBe(false);
  });
  it("allows generation under the cap", () => {
    expect(budgetDecision({ budgetUsd: 10, spentUsd: 2, inFlight: 0, reservePerJobUsd: 0.2 }).allowed).toBe(true);
  });
  it("blocks when spent reaches the cap", () => {
    expect(budgetDecision({ budgetUsd: 10, spentUsd: 10, inFlight: 0, reservePerJobUsd: 0 })).toMatchObject({
      allowed: false,
      code: "BUDGET_REACHED",
    });
  });
  it("counts running jobs so parallel clicks can't overshoot", () => {
    // 9.5 spent + 0.2 × (2 running + this one) = 10.1 > 10
    expect(budgetDecision({ budgetUsd: 10, spentUsd: 9.5, inFlight: 2, reservePerJobUsd: 0.2 }).allowed).toBe(false);
    expect(budgetDecision({ budgetUsd: 10, spentUsd: 9.5, inFlight: 1, reservePerJobUsd: 0.2 }).allowed).toBe(true);
  });
});

describe("Approval gate", () => {
  const draft = { status: "generated" as const, generatedImageUrl: "/uploads/ai-generated/x.webp" };
  it("approves only a finished draft with an AI output path", () => {
    expect(canApproveJob(draft)).toBeNull();
    expect(canApproveJob({ ...draft, status: "approved" })).toMatch(/already/);
    expect(canApproveJob({ ...draft, status: "queued" })).not.toBeNull();
    expect(canApproveJob({ ...draft, status: "rejected" })).not.toBeNull();
    expect(canApproveJob({ ...draft, generatedImageUrl: undefined })).not.toBeNull();
    expect(canApproveJob({ ...draft, generatedImageUrl: "/uploads/real-photo.jpg" })).not.toBeNull();
  });
  it("rejects only finished or failed drafts", () => {
    expect(canRejectJob({ status: "generated" })).toBeNull();
    expect(canRejectJob({ status: "failed" })).toBeNull();
    expect(canRejectJob({ status: "approved" })).not.toBeNull();
  });
  it("keeps approved and running jobs from being deleted", () => {
    expect(canDeleteJob({ status: "approved" })).not.toBeNull();
    expect(canDeleteJob({ status: "generating" })).not.toBeNull();
    expect(canDeleteJob({ status: "rejected" })).toBeNull();
  });
  it("reports a job whose worker died as stale after 5 minutes", () => {
    const now = Date.parse("2026-12-01T10:10:00Z");
    expect(isStaleJob({ status: "generating", startedAt: "2026-12-01T10:00:00Z", createdAt: "2026-12-01T10:00:00Z" }, now)).toBe(true);
    expect(isStaleJob({ status: "generating", startedAt: "2026-12-01T10:08:00Z", createdAt: "2026-12-01T10:08:00Z" }, now)).toBe(false);
    expect(isStaleJob({ status: "generated", createdAt: "2026-12-01T09:00:00Z" }, now)).toBe(false);
  });
});

describe("AI permissions", () => {
  it("lets Owner, Admin and Manager approve; editors only generate; order staff neither", () => {
    for (const role of ["owner", "admin", "manager"] as const) expect(hasPermission(role, "ai.approve")).toBe(true);
    expect(hasPermission("content_editor", "ai.generate")).toBe(true);
    expect(hasPermission("content_editor", "ai.approve")).toBe(false);
    expect(hasPermission("order_staff", "ai.generate")).toBe(false);
  });
  it("maps the AI routes", () => {
    expect(requiredApiPermission("/api/admin/ai-studio/generate", "POST")).toBe("ai.generate");
    expect(requiredApiPermission("/api/admin/ai-studio/approve", "PUT")).toBe("ai.approve");
    expect(requiredApiPermission("/api/admin/ai-studio/reject", "PUT")).toBe("ai.approve");
    expect(requiredApiPermission("/api/admin/ai-studio/settings", "PUT")).toBe("settings.manage");
    expect(requiredApiPermission("/api/admin/ai-studio/settings", "GET")).toBeNull();
    expect(requiredApiPermission("/api/admin/ai-studio", "DELETE")).toBe("ai.generate");
    expect(hasPermission("manager", "settings.manage")).toBe(false);
    expect(requiredPagePermission("/admin/ai-studio")).toBe("ai.generate");
  });
});
