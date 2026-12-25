/**
 * Account > Profile default shipping address: structured like checkout, with the same validation, and an
 * address saved earlier as free text must still show and stay editable (never parsed automatically).
 */
import { describe, expect, it } from "vitest";
import {
  EMPTY_PROFILE_ADDRESS,
  decideProfileAddress,
  isBlankProfileAddress,
  profileFormFromCustomer,
} from "../lib/profile-address";
import { shippingAddressErrors, validateShippingAddress } from "../lib/indian-address";

const good = { line1: "12 Test Street", landmark: "Near Test Park", city: "Chennai", state: "Tamil Nadu", pincode: "600001" };

describe("profileFormFromCustomer", () => {
  it("uses the structured address when there is one", () => {
    const r = profileFormFromCustomer({ address: "12 Test Street, Chennai", addressParts: good });
    expect(r.legacy).toBe(false);
    expect(r.form).toEqual(good);
  });

  it("puts an old free-text address in the first line and asks for the rest (no parsing)", () => {
    const r = profileFormFromCustomer({ address: "12 Test Street,\n  Madurai, Tamil Nadu 625001" });
    expect(r.legacy).toBe(true);
    expect(r.form).toEqual({ ...EMPTY_PROFILE_ADDRESS, line1: "12 Test Street, Madurai, Tamil Nadu 625001" });
    // city, state and PIN are left empty even though the text mentions them
    expect(r.form.city).toBe("");
    expect(r.form.state).toBe("");
    expect(r.form.pincode).toBe("");
  });

  it("does not shorten a long old address silently", () => {
    const long = "x".repeat(260);
    expect(profileFormFromCustomer({ address: long }).form.line1).toHaveLength(260);
  });

  it("treats incomplete structured parts as old text", () => {
    const r = profileFormFromCustomer({ address: "Old text", addressParts: { line1: "12 Test Street", city: "", state: "", pincode: "" } });
    expect(r.legacy).toBe(true);
    expect(r.form.line1).toBe("Old text");
  });

  it("gives an empty form when nothing is stored", () => {
    const r = profileFormFromCustomer({ address: "  " });
    expect(r).toEqual({ form: EMPTY_PROFILE_ADDRESS, legacy: false });
    expect(isBlankProfileAddress(r.form)).toBe(true);
  });
});

describe("decideProfileAddress", () => {
  it("keeps what is stored when the address was not touched (an old address does not block a name change)", () => {
    const legacy = profileFormFromCustomer({ address: "Old free text" }).form;
    expect(decideProfileAddress(legacy, false)).toEqual({ action: "keep" });
  });

  it("clears the address when every field was emptied on purpose", () => {
    expect(decideProfileAddress(EMPTY_PROFILE_ADDRESS, true)).toEqual({ action: "clear" });
  });

  it("saves a valid address, normalised", () => {
    const d = decideProfileAddress({ ...good, line1: "  12   Test Street ", pincode: "600001" }, true);
    expect(d).toEqual({ action: "save", value: { line1: "12 Test Street", landmark: "Near Test Park", city: "Chennai", state: "Tamil Nadu", pincode: "600001" } });
  });

  it("requires city, state and PIN after an old address was edited (same rules as checkout)", () => {
    const legacy = profileFormFromCustomer({ address: "Old free text" }).form;
    const d = decideProfileAddress(legacy, true);
    expect(d.action).toBe("invalid");
    if (d.action === "invalid") {
      expect(Object.keys(d.errors).sort()).toEqual(["city", "pincode", "state"]);
      expect(d.field).toBe("city");
    }
  });

  it.each([
    ["a PIN starting with 0", { ...good, pincode: "012345" }, "pincode"],
    ["a 5-digit PIN", { ...good, pincode: "60001" }, "pincode"],
    ["a state that is not in the list", { ...good, state: "Atlantis" }, "state"],
    ["a too-short first line", { ...good, line1: "ab" }, "line1"],
    ["a too-long landmark", { ...good, landmark: "l".repeat(101) }, "landmark"],
  ])("rejects %s", (_name, form, field) => {
    const d = decideProfileAddress(form, true);
    expect(d.action).toBe("invalid");
    if (d.action === "invalid") expect(d.field).toBe(field);
  });

  it("applies exactly the rules of shippingAddressErrors / validateShippingAddress", () => {
    for (const form of [good, { ...good, city: "" }, { ...good, pincode: "abc" }]) {
      const errors = shippingAddressErrors(form);
      const d = decideProfileAddress(form, true);
      expect(d.action === "invalid").toBe(Object.keys(errors).length > 0);
      expect(validateShippingAddress(form).ok).toBe(d.action === "save");
    }
  });
});
