import { describe, expect, it } from "vitest";
import { cleanTamilInput, hasTamilName, localizedDescription, localizedName } from "../lib/i18n/content";

// Obviously fake sample strings: these tests never contain real Tamil copy.
const item = { name: "English Name", displayName: "English Display", description: "English description", nameTa: "TA-SAMPLE-NAME", descriptionTa: "TA-SAMPLE-DESC" };

describe("localizedName / localizedDescription", () => {
  it("returns the Tamil text only for the Tamil locale", () => {
    expect(localizedName(item, "ta")).toBe("TA-SAMPLE-NAME");
    expect(localizedName(item, "en")).toBe("English Display");
    expect(localizedDescription(item, "ta")).toBe("TA-SAMPLE-DESC");
    expect(localizedDescription(item, "en")).toBe("English description");
  });

  it("falls back to English when the Tamil field is missing, empty or whitespace", () => {
    for (const blank of [undefined, null, "", "   ", "\n\t"]) {
      const it2 = { ...item, nameTa: blank, descriptionTa: blank };
      expect(localizedName(it2, "ta")).toBe("English Display");
      expect(localizedDescription(it2, "ta")).toBe("English description");
      expect(hasTamilName(it2, "ta")).toBe(false);
    }
  });

  it("uses name when there is no display name, and never throws on missing fields", () => {
    expect(localizedName({ name: "Plain" }, "ta")).toBe("Plain");
    expect(localizedName({}, "ta")).toBe("");
    expect(localizedDescription({}, "ta")).toBe("");
  });

  it("trims the Tamil name and normalises admin input", () => {
    expect(localizedName({ ...item, nameTa: "  TA-SAMPLE  " }, "ta")).toBe("TA-SAMPLE");
    expect(cleanTamilInput("  x  ")).toBe("x");
    expect(cleanTamilInput("   ")).toBeNull();
    expect(cleanTamilInput(undefined)).toBeNull();
    expect(cleanTamilInput(5)).toBeNull();
  });
});
