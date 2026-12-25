import { getCollection } from "./db";
import { parseCsv, CsvError } from "./csv";
import { addProductToDb } from "./products-store";
import { recordInitialStock } from "./inventory-store";
import { IMPORT_MAX_BYTES, validateImport, type ImportPreview, type ImportRowData } from "./product-import";

export class ImportError extends Error {
  constructor(message: string, public status = 400) {
    super(message);
  }
}

async function loadContext() {
  const catCol = await getCollection("categories");
  const prodCol = await getCollection("products");
  if (!catCol || !prodCol) {
    throw new ImportError("Importing products needs the database, which is not connected.", 503);
  }
  const [cats, prods] = await Promise.all([
    catCol.find({}, { projection: { name: 1, slug: 1 } }).toArray(),
    prodCol.find({}, { projection: { slug: 1, name: 1 } }).toArray(),
  ]);
  return {
    categories: cats.map((r) => ({ name: String(r.name), slug: String(r.slug) })),
    existingSlugs: new Set<string>(prods.map((r) => String(r.slug || "").trim().toLowerCase())),
    existingNames: new Set<string>(prods.map((r) => String(r.name || "").trim().toLowerCase())),
  };
}

function parseOrThrow(csv: unknown): string[][] {
  if (typeof csv !== "string" || csv.trim() === "") throw new ImportError("Choose a CSV file first.");
  if (Buffer.byteLength(csv, "utf8") > IMPORT_MAX_BYTES) {
    throw new ImportError("The file is larger than 1 MB. Split it into smaller files.", 413);
  }
  try {
    return parseCsv(csv);
  } catch (err) {
    if (err instanceof CsvError) throw new ImportError(err.message);
    throw err;
  }
}

export async function previewProductImport(csv: unknown): Promise<ImportPreview> {
  const table = parseOrThrow(csv);
  return validateImport(table, await loadContext());
}

export interface ImportResult {
  created: { id: string; name: string; slug: string }[];
  skipped: { line: number; name: string; errors: string[] }[];
  preview: ImportPreview;
}

function productBody(d: ImportRowData, id: string) {
  const body: Record<string, unknown> = {
    id,
    slug: d.slug,
    name: d.name,
    category: d.category,
    categorySlug: d.categorySlug,
    price: d.price,
    stock: d.stock,
    status: d.status,
    description: d.description,
    inStock: d.stock > 0,
  };
  if (d.mrp !== null) body.mrp = d.mrp;
  if (d.weight) body.weight = d.weight;
  if (d.photo) {
    body.image = d.photo;
    body.images = [d.photo];
  }
  return body;
}

export async function commitProductImport(csv: unknown, actor: string): Promise<ImportResult> {
  const table = parseOrThrow(csv);
  const preview = validateImport(table, await loadContext());
  if (preview.fatal.length) throw new ImportError(preview.fatal.join(" "));

  const created: ImportResult["created"] = [];
  const stamp = Date.now();
  let n = 0;
  for (const row of preview.rows) {
    if (!row.data) continue;
    n++;
    const product = await addProductToDb(productBody(row.data, `prod-${stamp}-${n}`));
    await recordInitialStock("product", product.id, Number(product.stock) || 0, actor);
    created.push({ id: product.id, name: product.name, slug: product.slug });
  }
  const skipped = preview.rows
    .filter((r) => !r.data)
    .map((r) => ({ line: r.line, name: r.display.name, errors: r.errors }));
  return { created, skipped, preview };
}
