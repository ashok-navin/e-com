import { describe, expect, it, vi } from "vitest";
import { shouldEmailTrackingUpdate } from "../lib/shipment";
import { decideDispatch, emptyEngineConfig, missingConfig, REVIEW_CONSENT_VERSIONS, CONSENT_TEXT_VERSION, type DispatchContext } from "../lib/notification-rules";

const sendMail = vi.fn(async (..._a: unknown[]) => ({ success: true }));
vi.mock("../lib/mailer", () => ({ sendMail: (...a: unknown[]) => sendMail(...a) }));

const base = { status: "shipped" as const, statusChanged: false, email: "buyer@example.test" };

describe("should the customer be emailed when tracking details change?", () => {
  it("emails the first time details are added to an already shipped order", () => {
    expect(shouldEmailTrackingUpdate({ ...base, before: {}, after: { courierName: "C", trackingNumber: "AWB1" } })).toBe(true);
    expect(shouldEmailTrackingUpdate({ ...base, status: "out_for_delivery", before: {}, after: { trackingUrl: "https://t.example.test/1" } })).toBe(true);
  });
  it("emails when the tracking number or link changes", () => {
    expect(shouldEmailTrackingUpdate({ ...base, before: { trackingNumber: "A" }, after: { trackingNumber: "B" } })).toBe(true);
    expect(shouldEmailTrackingUpdate({ ...base, before: { trackingNumber: "A" }, after: { trackingNumber: "A", trackingUrl: "https://t.example.test/A" } })).toBe(true);
  });
  it("does not email when nothing changed (editing the same values twice)", () => {
    const d = { courierName: "C", trackingNumber: "A" };
    expect(shouldEmailTrackingUpdate({ ...base, before: d, after: { ...d } })).toBe(false);
  });
  it("does not email for a courier-only edit once tracking exists, or when tracking is removed", () => {
    expect(shouldEmailTrackingUpdate({ ...base, before: { courierName: "C", trackingNumber: "A" }, after: { courierName: "D", trackingNumber: "A" } })).toBe(false);
    expect(shouldEmailTrackingUpdate({ ...base, before: { trackingNumber: "A" }, after: {} })).toBe(false);
    expect(shouldEmailTrackingUpdate({ ...base, before: {}, after: { courierName: "C" } })).toBe(false);
  });
  it("does not email together with a status change, outside shipped/out for delivery, or without an email", () => {
    expect(shouldEmailTrackingUpdate({ ...base, statusChanged: true, before: {}, after: { trackingNumber: "A" } })).toBe(false);
    expect(shouldEmailTrackingUpdate({ ...base, status: "delivered", before: {}, after: { trackingNumber: "A" } })).toBe(false);
    expect(shouldEmailTrackingUpdate({ ...base, email: "", before: {}, after: { trackingNumber: "A" } })).toBe(false);
    expect(shouldEmailTrackingUpdate({ ...base, email: "guest@example.com", before: {}, after: { trackingNumber: "A" } })).toBe(false);
    expect(shouldEmailTrackingUpdate({ ...base, email: null, before: {}, after: { trackingNumber: "A" } })).toBe(false);
  });
});

describe("tracking update email", () => {
  const order: any = {
    id: "DB-1", status: "shipped", paymentStatus: "pending", paymentMethod: "COD", deliveryCharge: 0, discount: 0, totalAmount: 100,
    items: [{ id: "p", name: "Comb", price: 100, quantity: 1 }],
    customer: { fullName: "A B", email: "buyer@example.test", address: "x" },
    courierName: "Test Courier", trackingNumber: "AWB-9", trackingUrl: "https://t.example.test/9", history: [{}, {}],
  };
  it("renders the same shipment block and sends through the mailer (mocked)", async () => {
    const { sendTrackingUpdateEmail, renderOrderEmail } = await import("../lib/order-emails");
    const { subject, html } = renderOrderEmail(order, "shipped", "tracking_update");
    expect(subject).toContain("tracking details");
    expect(html).toContain("AWB-9");
    expect(html).toContain("Track shipment");
    expect(await sendTrackingUpdateEmail(order)).toEqual({ sent: true, error: undefined });
    expect(sendMail).toHaveBeenCalledTimes(1);
    expect(await sendTrackingUpdateEmail({ ...order, customer: { ...order.customer, email: "" } })).toMatchObject({ sent: false });
    expect(sendMail).toHaveBeenCalledTimes(1);
  });
  it("reports a failed send without throwing", async () => {
    sendMail.mockResolvedValueOnce({ success: false, error: "smtp down" } as any);
    const { sendTrackingUpdateEmail } = await import("../lib/order-emails");
    expect(await sendTrackingUpdateEmail(order)).toEqual({ sent: false, error: "smtp down" });
  });
});

describe("review request rule (pure)", () => {
  const now = new Date("2026-12-16T06:00:00Z");
  const READY = emptyEngineConfig();
  READY.categories.review = { enabled: true, channels: ["whatsapp"], delayMinutes: 10, expiryHours: 48, cooldownDays: null, whatsappTemplate: { name: "r", language: "en", params: ["link"] }, pushTitle: null, pushBody: null };
  READY.quietHours = "none";
  READY.caps = { perDay: 5, perWeek: 10 };
  READY.maxAttempts = 3;
  READY.backoffMinutes = 5;
  const ctx = (over: Partial<DispatchContext> = {}): DispatchContext => ({
    now,
    schedule: { category: "review", channel: "whatsapp", expiresAt: new Date(now.getTime() + 3600_000), attempts: 0 },
    config: READY, consent: "granted", preferenceEnabled: true, channelReady: true,
    consentCoversCategory: true, review: { delivered: true, allReviewed: false }, sentLastDay: 0, sentLastWeek: 0, ...over,
  });
  it("is off by default and lists what the owner must still decide", () => {
    const missing = missingConfig(emptyEngineConfig(), "review", "whatsapp");
    expect(missing).toEqual(expect.arrayContaining(["category switched off", "delay", "expiry"]));
  });
  it("sends only when everything still holds", () => {
    expect(decideDispatch(ctx()).action).toBe("send");
  });
  it("cancels without consent, with consent that does not cover reviews, when no longer delivered or already reviewed", () => {
    expect(decideDispatch(ctx({ consent: "none" }))).toMatchObject({ action: "cancel" });
    expect(decideDispatch(ctx({ consent: "withdrawn" }))).toMatchObject({ action: "cancel" });
    expect(decideDispatch(ctx({ consentCoversCategory: false }))).toMatchObject({ action: "cancel", reason: "consent does not cover review requests" });
    expect(decideDispatch(ctx({ review: { delivered: false, allReviewed: false } }))).toMatchObject({ action: "cancel" });
    expect(decideDispatch(ctx({ review: { delivered: true, allReviewed: true } }))).toMatchObject({ action: "cancel" });
  });
  it("current consent wording names review requests", () => {
    expect(REVIEW_CONSENT_VERSIONS).toContain(CONSENT_TEXT_VERSION);
  });
});
