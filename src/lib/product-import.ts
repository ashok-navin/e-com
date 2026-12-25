import { startsLikeFormula, toCsv } from "./csv";

/**
 * Pure validation for the admin "Import products from CSV" feature (no I/O, unit-tested).
 * Rules mirror adding a product by hand (name and a positive price are required, stock is a whole number)
 * and never invent values: anything the sheet leaves empty stays empty.
 */

export const IMPORT_MAX_ROWS = 500;
export const IMPORT_MAX_BYTES = 1024 * 1024;
const MAX_CELL = 2000;

export type ImportField =
  | "name" | "category" | "price" | "mrp" | "stock" | "weight" | "material" | "description" | "status" | "photo";

/** Exact columns of the downloadable template, in order. */
export const TEMPLATE_HEADERS = [
  "name", "category", "price", "mrp", "stock", "weight_or_size", "material", "short_description", "status", "photo_url",
] as const;

const FIELD_FOR_TEMPLATE_HEADER: Record<string, ImportField> = {
  name: "name", category: "category", price: "price", mrp: "mrp", stock: "stock", weight_or_size: "weight",
  material: "material", short_description: "description", status: "status", photo_url: "photo",
};

/** Header spellings accepted (lower-case, punctuation and "(...)" notes removed). Includes the owner's own sheet. */
const HEADER_ALIASES: Record<ImportField, string[]> = {
  name: ["name", "product name", "product"],
  category: ["category", "category slug", "category name", "suggested category"],
  price: ["price", "price rs", "selling price"],
  mrp: ["mrp", "mrp rs"],
  stock: ["stock", "stock qty", "quantity"],
  weight: ["weight or size", "weight size", "weight", "size"],
  material: ["material"],
  description: ["short description", "description"],
  status: ["status"],
  photo: ["photo url", "photo", "image url", "image"],
};

export function importTemplateCsv(): string {
  // Header only plus no data rows: no example values that could be mistaken for real products.
  return toCsv([[...TEMPLATE_HEADERS]]);
}

function normalizeHeader(h: string): string {
  return h
    .toLowerCase()
    .replace(/\([^)]*\)/g, " ")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

export interface ColumnMap {
  fields: Partial<Record<ImportField, number>>;
  ignored: string[];
  errors: string[];
}

export function mapColumns(headerRow: string[]): ColumnMap {
  const fields: Partial<Record<ImportField, number>> = {};
  const ignored: string[] = [];
  const errors: string[] = [];
  headerRow.forEach((raw, idx) => {
    const label = raw.trim();
    if (!label) return;
    const direct = FIELD_FOR_TEMPLATE_HEADER[label.toLowerCase()];
    const norm = normalizeHeader(label);
    const field =
      direct || (Object.keys(HEADER_ALIASES) as ImportField[]).find((f) => HEADER_ALIASES[f].includes(norm));
    if (!field) {
      ignored.push(label);
    } else if (fields[field] !== undefined) {
      errors.push(`The column "${label}" appears more than once (it means "${field}"). Keep only one.`);
    } else {
      fields[field] = idx;
    }
  });
  for (const req of ["name", "category", "price"] as ImportField[]) {
    if (fields[req] === undefined) {
      const tpl = Object.entries(FIELD_FOR_TEMPLATE_HEADER).find(([, f]) => f === req)![0];
      errors.push(`The required column "${tpl}" is missing from the first row of the file.`);
    }
  }
  return { fields, ignored, errors };
}

export function slugifyName(name: string): string {
  return name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}

/** "249", "249.50", "1,250", "Rs 249", "₹249" -> number; anything else -> null. */
export function parseMoney(raw: string): number | null {
  let s = raw.trim().replace(/^(?:rs\.?|inr|₹)\s*/i, "");
  if (/^\d{1,3}(,\d{2,3})+(\.\d+)?$/.test(s)) s = s.replace(/,/g, "");
  if (!/^\d+(\.\d{1,2})?$/.test(s)) return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

export type RowLevel = "ok" | "warning" | "error";

export interface ImportRowData {
  name: string;
  slug: string;
  category: string;
  categorySlug: string;
  price: number;
  mrp: number | null;
  stock: number;
  weight: string;
  description: string;
  status: "Unpublished" | "Published";
  photo: string;
}

export interface ImportRowResult {
  /** Line number in the file (the header is line 1). */
  line: number;
  level: RowLevel;
  errors: string[];
  warnings: string[];
  /** Cells as read, for the preview table. */
  display: { name: string; category: string; price: string; mrp: string; stock: string; weight: string; status: string };
  /** Present only when level is not "error". */
  data?: ImportRowData;
}

export interface ImportContext {
  categories: { name: string; slug: string }[];
  /** Lower-cased slugs and names of every product already in the store (any status, archived included). */
  existingSlugs: ReadonlySet<string>;
  existingNames: ReadonlySet<string>;
}

export interface ImportPreview {
  fatal: string[];
  ignoredColumns: string[];
  rows: ImportRowResult[];
  blankRowsSkipped: number;
  counts: { total: number; ok: number; warning: number; error: number; importable: number };
}

function emptyPreview(fatal: string[], ignoredColumns: string[] = []): ImportPreview {
  return { fatal, ignoredColumns, rows: [], blankRowsSkipped: 0, counts: { total: 0, ok: 0, warning: 0, error: 0, importable: 0 } };
}

export function validateImport(table: string[][], ctx: ImportContext): ImportPreview {
  if (table.length === 0) return emptyPreview(["The file is empty."]);
  const cols = mapColumns(table[0]);
  if (cols.errors.length) return emptyPreview(cols.errors, cols.ignored);
  const body = table.slice(1);

  const cell = (r: string[], f: ImportField): string => {
    const i = cols.fields[f];
    return i === undefined ? "" : String(r[i] ?? "").trim();
  };

  // Rows with nothing in any product column (the owner's sheet has a pre-filled category column) are skipped
  const meaningful: ImportField[] = ["name", "price", "mrp", "stock", "weight", "material", "description", "photo"];
  const isBlank = (r: string[]) => meaningful.every((f) => cell(r, f) === "");
  const used = body.map((r, i) => ({ r, line: i + 2 })).filter(({ r }) => !isBlank(r));
  const blankRowsSkipped = body.length - used.length;

  if (used.length === 0) return { ...emptyPreview(["There are no product rows in the file."], cols.ignored), blankRowsSkipped };
  if (used.length > IMPORT_MAX_ROWS) {
    return emptyPreview([`The file has ${used.length} product rows; the limit is ${IMPORT_MAX_ROWS} per import. Split it into smaller files.`], cols.ignored);
  }

  const catBySlug = new Map(ctx.categories.map((c) => [c.slug.toLowerCase(), c]));
  const catByName = new Map(ctx.categories.map((c) => [c.name.trim().toLowerCase(), c]));
  const seenSlugs = new Map<string, number>();
  const seenNames = new Map<string, number>();

  const rows: ImportRowResult[] = used.map(({ r, line }) => {
    const errors: string[] = [];
    const warnings: string[] = [];
    const name = cell(r, "name");
    const categoryRaw = cell(r, "category");
    const priceRaw = cell(r, "price");
    const mrpRaw = cell(r, "mrp");
    const stockRaw = cell(r, "stock");
    const weight = cell(r, "weight");
    const material = cell(r, "material");
    const descriptionRaw = cell(r, "description");
    const statusRaw = cell(r, "status");
    const photo = cell(r, "photo");

    // Name and slug
    const slug = slugifyName(name);
    if (!name) errors.push("Name is missing.");
    else if (name.length > 255) errors.push("Name is longer than 255 characters.");
    else if (!slug) errors.push("Name needs at least one letter or number (the web address is made from it).");
    else if (slug.length > 150) errors.push("Name is too long for a web address (more than 150 characters once converted).");
    if (name && slug) {
      const lname = name.toLowerCase();
      if (ctx.existingSlugs.has(slug)) errors.push(`A product with the web address "${slug}" already exists. Change the name or edit that product instead.`);
      else if (ctx.existingNames.has(lname)) errors.push(`A product named "${name}" already exists. Change the name or edit that product instead.`);
      const dupSlugLine = seenSlugs.get(slug);
      const dupNameLine = seenNames.get(lname);
      if (dupSlugLine !== undefined) errors.push(`Same name or web address ("${slug}") as line ${dupSlugLine} in this file.`);
      else if (dupNameLine !== undefined) errors.push(`Same name as line ${dupNameLine} in this file.`);
      if (!seenSlugs.has(slug)) seenSlugs.set(slug, line);
      if (!seenNames.has(lname)) seenNames.set(lname, line);
    }

    // Category
    let category = "";
    let categorySlug = "";
    if (!categoryRaw) errors.push("Category is missing.");
    else {
      const hit = catBySlug.get(categoryRaw.toLowerCase()) || catByName.get(categoryRaw.toLowerCase());
      if (!hit) errors.push(`Unknown category "${categoryRaw}". Use the name or slug of an existing category.`);
      else {
        category = hit.name;
        categorySlug = hit.slug;
      }
    }

    // Price (required, as when adding by hand)
    let price = 0;
    if (!priceRaw) errors.push("Price is missing. A product cannot be added without a selling price.");
    else {
      const p = parseMoney(priceRaw);
      if (p === null) errors.push(`Price "${priceRaw}" is not a number (use digits like 249 or 249.50).`);
      else if (p <= 0) errors.push("Price must be greater than 0.");
      else if (p > 99999999.99) errors.push("Price is too large.");
      else price = p;
    }

    // MRP (only when given)
    let mrp: number | null = null;
    if (mrpRaw) {
      const m = parseMoney(mrpRaw);
      if (m === null) errors.push(`MRP "${mrpRaw}" is not a number (use digits like 299).`);
      else if (m <= 0) errors.push("MRP must be greater than 0 (or leave it empty).");
      else if (m > 99999999.99) errors.push("MRP is too large.");
      else if (price > 0 && m < price) errors.push(`MRP (${m}) is lower than the price (${price}).`);
      else mrp = m;
    }

    // Stock (whole number; empty stays empty = 0)
    let stock = 0;
    if (stockRaw === "") {
      warnings.push("Stock is empty: saved as 0 (out of stock). Set it before publishing.");
    } else if (!/^\d+$/.test(stockRaw)) {
      errors.push(`Stock "${stockRaw}" must be a whole number of 0 or more.`);
    } else if (Number(stockRaw) > 1_000_000) {
      errors.push("Stock is too large.");
    } else {
      stock = Number(stockRaw);
    }

    if (weight.length > 50) errors.push("Weight or size is longer than 50 characters.");
    if (material.length > 100) errors.push("Material is longer than 100 characters.");
    if (descriptionRaw.length > MAX_CELL) errors.push(`Short description is longer than ${MAX_CELL} characters.`);
    if (name.length > MAX_CELL) errors.push("Name is too long.");

    // Status (default: not published)
    let status: "Unpublished" | "Published" = "Unpublished";
    if (statusRaw) {
      const s = statusRaw.toLowerCase();
      if (s === "draft" || s === "unpublished") status = "Unpublished";
      else if (s === "published") {
        status = "Published";
        warnings.push("Status is Published: this product goes live in the shop as soon as you confirm.");
      } else errors.push(`Status "${statusRaw}" is not recognised. Use Draft or Published, or leave it empty for Draft.`);
    }

    // Photo: only an https URL or an existing site path; never fetched or changed here
    if (photo) {
      const ok =
        photo.length <= 255 &&
        !/\s/.test(photo) &&
        !photo.includes("..") &&
        (/^https:\/\/[^/\s]+\/\S*$/i.test(photo) || /^\/(?:images|uploads)\/[^\s?#]+$/.test(photo));
      if (!ok) errors.push(`Photo "${photo.slice(0, 60)}" must be a full https:// link or a site path starting with /images/ or /uploads/ (255 characters at most).`);
    }

    // Spreadsheet formulas are kept as plain text; tell the admin
    for (const [label, v] of [["Name", name], ["Material", material], ["Short description", descriptionRaw], ["Weight or size", weight]] as const) {
      if (v && startsLikeFormula(v)) {
        warnings.push(`${label} starts with = + - or @. It is saved as plain text, never as a formula.`);
      }
    }

    const description = [material ? `Material: ${material}` : "", descriptionRaw].filter(Boolean).join("\n\n");

    const level: RowLevel = errors.length ? "error" : warnings.length ? "warning" : "ok";
    return {
      line,
      level,
      errors,
      warnings,
      display: { name, category: categoryRaw, price: priceRaw, mrp: mrpRaw, stock: stockRaw, weight, status: statusRaw },
      data: errors.length
        ? undefined
        : { name, slug, category, categorySlug, price, mrp, stock, weight, description, status, photo },
    };
  });

  const count = (l: RowLevel) => rows.filter((x) => x.level === l).length;
  return {
    fatal: [],
    ignoredColumns: cols.ignored,
    rows,
    blankRowsSkipped,
    counts: { total: rows.length, ok: count("ok"), warning: count("warning"), error: count("error"), importable: rows.filter((x) => x.data).length },
  };
}
