import { describe, expect, it } from "vitest";
import { NextRequest } from "next/server";
import { csvCell, parseCsv, startsLikeFormula, toCsv, CsvError } from "../lib/csv";
import { IMPORT_MAX_ROWS, importTemplateCsv, mapColumns, parseMoney, TEMPLATE_HEADERS, validateImport, type ImportContext } from "../lib/product-import";
import { requiredApiPermission, requiredPagePermission, hasPermission } from "../lib/permissions";

describe("parseCsv", () => {
  it("reads plain rows", () => {
    expect(parseCsv("a,b,c\n1,2,3\n")).toEqual([["a", "b", "c"], ["1", "2", "3"]]);
  });
  it("handles quoted commas, doubled quotes and line breaks inside quotes", () => {
    expect(parseCsv('name,desc\n"Comb, wide","He said ""hi""\nsecond line"\n')).toEqual([
      ["name", "desc"],
      ["Comb, wide", 'He said "hi"\nsecond line'],
    ]);
  });
  it("strips a UTF-8 BOM and keeps Tamil text", () => {
    expect(parseCsv("﻿name,tamil\nComb,சீப்பு")).toEqual([["name", "tamil"], ["Comb", "சீப்பு"]]);
  });
  it("accepts CRLF, lone CR and no final newline", () => {
    expect(parseCsv("a,b\r\n1,2\r\n3,4")).toEqual([["a", "b"], ["1", "2"], ["3", "4"]]);
    expect(parseCsv("a,b\r1,2")).toEqual([["a", "b"], ["1", "2"]]);
  });
  it("drops empty and comma-only rows but keeps empty cells", () => {
    expect(parseCsv("a,b,c\n\n,,\n1,,3\n   ,  ,\n")).toEqual([["a", "b", "c"], ["1", "", "3"]]);
  });
  it("detects semicolon and tab separated files", () => {
    expect(parseCsv("a;b\n1;2")).toEqual([["a", "b"], ["1", "2"]]);
    expect(parseCsv("a\tb\n1\t2")).toEqual([["a", "b"], ["1", "2"]]);
  });
  it("rejects an unclosed quote and binary content", () => {
    expect(() => parseCsv('a,b\n"oops,2')).toThrow(CsvError);
    expect(() => parseCsv("PK\u0000\u0003")).toThrow(CsvError);
  });
});

describe("csv output escaping", () => {
  it("escapes formula starters, quotes and newlines", () => {
    expect(startsLikeFormula("=1+1")).toBe(true);
    expect(csvCell("=HYPERLINK(\"x\")")).toBe(`"'=HYPERLINK(""x"")"`);
    expect(csvCell("+91 98")).toBe("'+91 98");
    expect(csvCell("-5")).toBe("'-5");
    expect(csvCell("@sum")).toBe("'@sum");
    expect(csvCell("a,b")).toBe('"a,b"');
    expect(csvCell(12.5)).toBe("12.5");
    expect(csvCell(null)).toBe("");
  });
  it("the template is exactly the importable columns", () => {
    expect(importTemplateCsv()).toBe("﻿" + TEMPLATE_HEADERS.join(",") + "\r\n");
    expect(TEMPLATE_HEADERS).toEqual(["name", "category", "price", "mrp", "stock", "weight_or_size", "material", "short_description", "status", "photo_url"]);
    expect(toCsv([["x"]])).toBe("﻿x\r\n");
  });
});

const ctx: ImportContext = {
  categories: [
    { name: "Daily Essentials", slug: "daily-essentials" },
    { name: "Bamboo Crafts", slug: "bamboo-crafts" },
  ],
  existingSlugs: new Set(["dual-tooth-comb"]),
  existingNames: new Set(["dual tooth comb"]),
};
const H = "name,category,price,mrp,stock,weight_or_size,material,short_description,status,photo_url";
const run = (...lines: string[]) => validateImport(parseCsv([H, ...lines].join("\n")), ctx);

describe("validateImport", () => {
  it("accepts a clean row as a draft with only the values given", () => {
    const p = run("Neem Comb,Daily Essentials,199,249,10,15 cm,Neem wood,Handmade comb,,https://example.com/a.jpg");
    const r = p.rows[0];
    expect(r.level).toBe("ok");
    expect(r.data).toMatchObject({ name: "Neem Comb", slug: "neem-comb", categorySlug: "daily-essentials", price: 199, mrp: 249, stock: 10, status: "Unpublished", weight: "15 cm" });
    expect(r.data!.description).toBe("Material: Neem wood\n\nHandmade comb");
  });
  it("never invents values: empty MRP, description and photo stay empty, empty stock is 0 with a warning", () => {
    const r = run("Bamboo Tray,bamboo-crafts,50,,,,,,,").rows[0];
    expect(r.level).toBe("warning");
    expect(r.data).toMatchObject({ mrp: null, description: "", photo: "", weight: "", stock: 0 });
    expect(r.warnings.join(" ")).toMatch(/Stock is empty/);
  });
  it("reports each problem with its reason", () => {
    const p = run(
      ",Daily Essentials,10,,1,,,,,",
      "A,Daily Essentials,,,1,,,,,",
      "B,Daily Essentials,abc,,1,,,,,",
      "C,Daily Essentials,0,,1,,,,,",
      "D,Daily Essentials,100,50,1,,,,,",
      "E,Nope,100,,1,,,,,",
      "F,,100,,1,,,,,",
      "G,Daily Essentials,100,,1.5,,,,,",
      "H,Daily Essentials,100,,-2,,,,,",
      "Dual Tooth Comb,Daily Essentials,100,,1,,,,,",
      "I,Daily Essentials,100,,1,,,,archived,",
      "J,Daily Essentials,100,,1,,,,,javascript:alert(1)",
      "K,Daily Essentials,100,,1,,,,,/images/../secret.png"
    );
    const msg = p.rows.map((r) => r.errors.join(" | "));
    expect(msg[0]).toMatch(/Name is missing/);
    expect(msg[1]).toMatch(/Price is missing/);
    expect(msg[2]).toMatch(/not a number/);
    expect(msg[3]).toMatch(/greater than 0/);
    expect(msg[4]).toMatch(/MRP \(50\) is lower than the price \(100\)/);
    expect(msg[5]).toMatch(/Unknown category "Nope"/);
    expect(msg[6]).toMatch(/Category is missing/);
    expect(msg[7]).toMatch(/whole number/);
    expect(msg[8]).toMatch(/whole number/);
    expect(msg[9]).toMatch(/already exists/);
    expect(msg[10]).toMatch(/not recognised/);
    expect(msg[11]).toMatch(/Photo/);
    expect(msg[12]).toMatch(/Photo/);
    expect(p.rows.every((r) => r.level === "error" && !r.data)).toBe(true);
    expect(p.counts).toMatchObject({ total: 13, error: 13, importable: 0 });
  });
  it("flags duplicates inside the file by slug or name, citing the first line", () => {
    const p = run("Neem Comb,Daily Essentials,10,,1,,,,,", "neem  comb!,Daily Essentials,10,,1,,,,,", "Other,Daily Essentials,10,,1,,,,,");
    expect(p.rows.map((r) => r.level)).toEqual(["ok", "error", "ok"]);
    expect(p.rows[1].errors[0]).toMatch(/line 2/);
  });
  it("matches categories by name or slug, ignoring case", () => {
    const p = run("A,BAMBOO CRAFTS,10,,1,,,,,", "B,bamboo-crafts,10,,1,,,,,");
    expect(p.rows.map((r) => r.data?.categorySlug)).toEqual(["bamboo-crafts", "bamboo-crafts"]);
  });
  it("keeps formula-looking text as plain text and warns", () => {
    const r = run('=cmd|calc,Daily Essentials,10,,1,,,,,').rows[0];
    expect(r.data?.name).toBe("=cmd|calc");
    expect(r.warnings.join(" ")).toMatch(/plain text, never as a formula/);
  });
  it("Published status is allowed but warned; Draft is the default", () => {
    expect(run("A,Daily Essentials,10,,1,,,,Published,").rows[0]).toMatchObject({ level: "warning", data: { status: "Published" } });
    expect(run("A,Daily Essentials,10,,1,,,,Draft,").rows[0].data?.status).toBe("Unpublished");
  });
  it("skips blank rows (a pre-filled category alone does not count) and numbers lines like the file", () => {
    const p = run("A,Daily Essentials,10,,1,,,,,", ",Daily Essentials,,,,,,,,", "B,Daily Essentials,10,,1,,,,,");
    expect(p.blankRowsSkipped).toBe(1);
    expect(p.rows.map((r) => r.line)).toEqual([2, 4]);
  });
  it("fails the whole file for a missing required column, an empty file and too many rows", () => {
    expect(validateImport(parseCsv("name,price\nA,1"), ctx).fatal.join(" ")).toMatch(/"category" is missing/);
    expect(validateImport([], ctx).fatal).toEqual(["The file is empty."]);
    expect(run().fatal.join(" ")).toMatch(/no product rows/);
    const many = Array.from({ length: IMPORT_MAX_ROWS + 1 }, (_, i) => `P${i},Daily Essentials,10,,1,,,,,`);
    expect(run(...many).fatal.join(" ")).toMatch(/limit is 500/);
    expect(run(...many.slice(0, IMPORT_MAX_ROWS)).counts.importable).toBe(IMPORT_MAX_ROWS);
  });
  it("accepts the owner's own sheet headers and ignores the others", () => {
    const sheet = ["#", "PRODUCT NAME (yours)", "Suggested category (existing)", "PRICE Rs", "MRP Rs", "STOCK", "WEIGHT or SIZE", "PHOTO FILE NAME"].join(",");
    const p = validateImport(parseCsv(`${sheet}\n1,Neem Comb,Daily Essentials,199,,5,15 cm,comb.jpg`), ctx);
    expect(p.rows[0].data).toMatchObject({ name: "Neem Comb", price: 199, stock: 5, weight: "15 cm", photo: "" });
    expect(p.ignoredColumns).toEqual(["#", "PHOTO FILE NAME"]);
  });
  it("rejects a repeated column", () => {
    expect(mapColumns(["name", "Product name", "category", "price"]).errors[0]).toMatch(/more than once/);
  });
  it("parses money strictly", () => {
    expect(parseMoney("1,250")).toBe(1250);
    expect(parseMoney("Rs 249.5")).toBe(249.5);
    expect(parseMoney("₹99")).toBe(99);
    expect(parseMoney("1.234")).toBeNull();
    expect(parseMoney("12abc")).toBeNull();
    expect(parseMoney("-5")).toBeNull();
    expect(parseMoney("1e3")).toBeNull();
  });
});

describe("import permissions", () => {
  it("needs catalog.manage for the import API (any method) and page", () => {
    expect(requiredApiPermission("/api/admin/products-import", "GET")).toBe("catalog.manage");
    expect(requiredApiPermission("/api/admin/products-import", "POST")).toBe("catalog.manage");
    expect(requiredPagePermission("/admin/products/import")).toBe("catalog.manage");
    expect(hasPermission("order_staff", "catalog.manage")).toBe(false);
    expect(hasPermission("manager", "catalog.manage")).toBe(true);
  });
  it("middleware: 401 without a session, 403 for a role without catalog.manage, through for the owner", async () => {
    const { middleware } = await import("../middleware");
    const { createToken, ADMIN_COOKIE } = await import("../lib/session");
    const call = (method: string, role?: string) => {
      const headers = new Headers();
      if (role) headers.set("cookie", `${ADMIN_COOKIE}=${createToken("admin", "x@example.test", "x@example.test", role as never)}`);
      return middleware(new NextRequest(new URL("/api/admin/products-import", "http://localhost"), { method, headers }));
    };
    expect((await call("POST")).status).toBe(401);
    expect((await call("GET")).status).toBe(401);
    expect((await call("POST", "order_staff")).status).toBe(403);
    expect((await call("GET", "content_editor")).status).toBe(403);
    expect((await call("POST", "owner")).status).not.toBe(403);
  });
});
