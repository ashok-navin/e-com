/**
 * Structured Indian delivery address: the shared rules (src/lib/indian-address.ts) and the two
 * server-side entry points that apply them (order customer details, saved addresses).
 */
import { describe, expect, it } from "vitest";
import {
  INDIAN_STATES,
  PINCODE_RE,
  composeAddress,
  shippingAddressErrors,
  shippingFromColumns,
  validateShippingAddress,
} from "../lib/indian-address";
import { validateCustomerDetails } from "../lib/validation";
import { validateAddressInput } from "../lib/addresses-store";

const good = { line1: "12 Test Street, Testville", landmark: "Near Test Park", city: "Chennai", state: "Tamil Nadu", pincode: "600001" };

describe("PIN code format", () => {
  it.each(["600001", "110001", "999999", "100000"])("accepts %s", (pin) => {
    expect(PINCODE_RE.test(pin)).toBe(true);
  });
  it.each(["012345", "60001", "6000011", "60000a", "600 001", " 600001", "", "६००००१"])("rejects %j", (pin) => {
    expect(PINCODE_RE.test(pin)).toBe(false);
  });
});

describe("state list", () => {
  it("has the 28 states and 8 union territories, each once", () => {
    expect(INDIAN_STATES).toHaveLength(36);
    expect(new Set(INDIAN_STATES).size).toBe(36);
    for (const s of ["Tamil Nadu", "Telangana", "Delhi", "Ladakh", "Puducherry", "Dadra and Nagar Haveli and Daman and Diu"]) {
      expect(INDIAN_STATES).toContain(s);
    }
  });
});

describe("validateShippingAddress", () => {
  it("accepts a complete address and trims every part", () => {
    const r = validateShippingAddress({ line1: "  12 Test Street,\n Testville ", landmark: " ", city: " Chennai ", state: "Tamil Nadu", pincode: " 600001 " });
    expect(r).toEqual({ ok: true, value: { line1: "12 Test Street, Testville", city: "Chennai", state: "Tamil Nadu", pincode: "600001" } });
  });

  it("treats the landmark as optional", () => {
    expect(validateShippingAddress({ ...good, landmark: undefined }).ok).toBe(true);
    expect(validateShippingAddress(good)).toMatchObject({ ok: true, value: { landmark: "Near Test Park" } });
  });

  it.each([
    ["line1", { ...good, line1: "" }],
    ["line1", { ...good, line1: "x".repeat(201) }],
    ["landmark", { ...good, landmark: "x".repeat(101) }],
    ["city", { ...good, city: "" }],
    ["city", { ...good, city: "12345" }],
    ["state", { ...good, state: "" }],
    ["state", { ...good, state: "Atlantis" }],
    ["state", { ...good, state: "tamil nadu" }],
    ["pincode", { ...good, pincode: "" }],
    ["pincode", { ...good, pincode: "012345" }],
    ["pincode", { ...good, pincode: "60001" }],
    ["pincode", { ...good, pincode: 600001 }],
  ])("reports the %s problem", (field, input) => {
    const r = validateShippingAddress(input);
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.field).toBe(field);
      expect(r.error.length).toBeGreaterThan(5);
    }
    expect(Object.keys(shippingAddressErrors(input))).toEqual([field]);
  });

  it.each([null, undefined, "12 Test Street, Chennai 600001", 42, []])("rejects a non-object (%j)", (input) => {
    expect(validateShippingAddress(input).ok).toBe(false);
  });
});

describe("composeAddress / shippingFromColumns", () => {
  it("builds the single line older readers use", () => {
    expect(composeAddress(good)).toBe("12 Test Street, Testville, Near Test Park, Chennai, Tamil Nadu - 600001");
    expect(composeAddress({ ...good, landmark: undefined })).toBe("12 Test Street, Testville, Chennai, Tamil Nadu - 600001");
    expect(composeAddress(good)).not.toContain("\n");
  });

  it("returns nothing for a row saved before the structured columns", () => {
    expect(shippingFromColumns({ line1: null, landmark: null, city: null, state: null, pincode: null })).toBeUndefined();
    expect(shippingFromColumns({})).toBeUndefined();
    expect(shippingFromColumns({ ...good, landmark: null })).toEqual({ line1: good.line1, city: "Chennai", state: "Tamil Nadu", pincode: "600001" });
  });
});

describe("validateCustomerDetails (order API)", () => {
  const base = { fullName: "Test Buyer", email: "buyer@example.test", phone: "9000000001" };

  it("requires the structured address and composes the text on the server", () => {
    const r = validateCustomerDetails({ ...base, address: "whatever the browser sent", shipping: good });
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.customer.shipping).toEqual(good);
      expect(r.customer.address).toBe("12 Test Street, Testville, Near Test Park, Chennai, Tamil Nadu - 600001");
    }
  });

  it("refuses a free-text-only address", () => {
    const r = validateCustomerDetails({ ...base, address: "12 Test Street, Chennai 600001" });
    expect(r.ok).toBe(false);
  });

  it.each([
    [{ ...good, pincode: "012345" }, /PIN code/],
    [{ ...good, pincode: "6000" }, /PIN code/],
    [{ ...good, state: "Atlantis" }, /state/],
    [{ ...good, city: "" }, /city/],
    [{ ...good, line1: "" }, /house/],
  ])("refuses %j", (shipping, message) => {
    const r = validateCustomerDetails({ ...base, shipping });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toMatch(message);
  });
});

describe("validateAddressInput (saved addresses)", () => {
  const base = { fullName: "Test Buyer", phone: "+91 90000 00001" };

  it("stores the parts and the composed line", () => {
    const r = validateAddressInput({ ...base, ...good, label: "Home" });
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.value).toMatchObject({ ...good, label: "Home", phone: "9000000001", address: composeAddress(good) });
    }
  });

  it("refuses free text only, a bad PIN code and an unknown state", () => {
    expect(validateAddressInput({ ...base, address: "12 Test Street, Chennai 600001" } as Record<string, unknown>).ok).toBe(false);
    expect(validateAddressInput({ ...base, ...good, pincode: "000000" }).ok).toBe(false);
    expect(validateAddressInput({ ...base, ...good, state: "Madras" }).ok).toBe(false);
  });
});
