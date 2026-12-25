"use client";
import React, { useRef, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Download, Upload, Loader2, CheckCircle2, AlertTriangle, XCircle, FileSpreadsheet } from "lucide-react";
import { AdminShell } from "@/components/admin/AdminShell";
import type { ImportPreview, ImportRowResult } from "@/lib/product-import";

const MAX_BYTES = 1024 * 1024;

type Created = { id: string; name: string; slug: string };
type Skipped = { line: number; name: string; errors: string[] };

const LEVEL_STYLE: Record<ImportRowResult["level"], { label: string; cls: string; Icon: React.ElementType }> = {
  ok: { label: "OK", cls: "bg-green-100 text-green-900 border-green-300", Icon: CheckCircle2 },
  warning: { label: "Warning", cls: "bg-amber-100 text-amber-900 border-amber-300", Icon: AlertTriangle },
  error: { label: "Error", cls: "bg-red-100 text-red-900 border-red-300", Icon: XCircle },
};

export default function ImportProductsPage() {
  const fileRef = useRef<HTMLInputElement>(null);
  const [csv, setCsv] = useState<string>("");
  const [fileName, setFileName] = useState("");
  const [preview, setPreview] = useState<ImportPreview | null>(null);
  const [busy, setBusy] = useState<"preview" | "commit" | null>(null);
  const [error, setError] = useState("");
  const [done, setDone] = useState<{ created: Created[]; skipped: Skipped[] } | null>(null);

  const reset = () => {
    setCsv("");
    setFileName("");
    setPreview(null);
    setError("");
    setDone(null);
    if (fileRef.current) fileRef.current.value = "";
  };

  async function call(action: "preview" | "commit", text: string) {
    const res = await fetch("/api/admin/products-import", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action, csv: text }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.success) throw new Error(data.error || "Something went wrong. Nothing was saved.");
    return data;
  }

  async function onFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    setPreview(null);
    setDone(null);
    setError("");
    if (!file) return;
    if (file.size > MAX_BYTES) {
      setError("The file is larger than 1 MB. Split it into smaller files (500 products at most each).");
      return;
    }
    setFileName(file.name);
    setBusy("preview");
    try {
      const text = await file.text();
      if (text.includes("�")) {
        throw new Error('Some characters could not be read. In Excel use "Save As" and choose "CSV UTF-8 (Comma delimited)", then upload again.');
      }
      setCsv(text);
      const data = await call("preview", text);
      setPreview(data.preview);
    } catch (err: any) {
      setError(err.message || "Could not read the file.");
    } finally {
      setBusy(null);
    }
  }

  async function onConfirm() {
    setBusy("commit");
    setError("");
    try {
      const data = await call("commit", csv);
      setDone({ created: data.created, skipped: data.skipped });
      setPreview(null);
      setCsv("");
    } catch (err: any) {
      setError(err.message);
    } finally {
      setBusy(null);
    }
  }

  const importable = preview?.counts.importable ?? 0;

  return (
    <AdminShell title="Import products">
      <div className="max-w-6xl mx-auto">
        <Link href="/admin/products" className="inline-flex items-center gap-1 text-sm font-semibold text-stone-700 hover:text-[#0284C7] mb-4">
          <ArrowLeft className="w-4 h-4" aria-hidden="true" /> Back to products
        </Link>
        <h1 className="text-xl font-bold text-[#0F2942]">Import products from CSV</h1>
        <p className="text-sm text-stone-600 mt-1 mb-6">
          Add many products at once. Nothing is saved until you check the preview and confirm. Imported products are saved
          as Drafts (hidden from the shop) unless the status column says Published.
        </p>

        <section aria-labelledby="step1" className="bg-white border border-stone-200 rounded-2xl p-4 sm:p-5 mb-4">
          <h2 id="step1" className="font-bold text-stone-900">1. Get the template</h2>
          <p className="text-sm text-stone-600 mt-1">
            Columns: name, category (name or slug of an existing category), price, mrp (optional), stock, weight_or_size,
            material, short_description, status (Draft or Published, empty means Draft), photo_url (optional). Required:
            name, category and price. Cells you leave empty stay empty; nothing is filled in for you. Material is saved as the
            first line of the description. Cells starting with = + - or @ are kept as plain text.
          </p>
          <a
            href="/api/admin/products-import"
            className="mt-3 inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-stone-300 bg-white hover:bg-stone-50 text-stone-800 text-sm font-semibold"
          >
            <Download className="w-4 h-4" aria-hidden="true" /> Download CSV template
          </a>
        </section>

        <section aria-labelledby="step2" className="bg-white border border-stone-200 rounded-2xl p-4 sm:p-5 mb-4">
          <h2 id="step2" className="font-bold text-stone-900">2. Upload your file</h2>
          <p className="text-sm text-stone-600 mt-1">
            CSV file, up to 500 products and 1 MB. From Excel choose &quot;CSV UTF-8 (Comma delimited)&quot;.
          </p>
          <div className="mt-3 flex flex-wrap items-center gap-3">
            <label
              htmlFor="csv-file"
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#0284C7] hover:bg-[#0369A1] text-white text-sm font-semibold cursor-pointer focus-within:ring-2 focus-within:ring-offset-2 focus-within:ring-[#0284C7]"
            >
              <Upload className="w-4 h-4" aria-hidden="true" /> Choose CSV file
            </label>
            <input id="csv-file" ref={fileRef} type="file" accept=".csv,text/csv" onChange={onFile} disabled={busy !== null} className="sr-only" />
            {fileName && (
              <span className="inline-flex items-center gap-2 text-sm text-stone-700">
                <FileSpreadsheet className="w-4 h-4" aria-hidden="true" /> {fileName}
              </span>
            )}
            {busy === "preview" && (
              <span className="inline-flex items-center gap-2 text-sm text-stone-700" role="status">
                <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" /> Checking the file...
              </span>
            )}
          </div>
        </section>

        <div aria-live="polite">
          {error && (
            <div role="alert" className="mb-4 rounded-xl border border-red-300 bg-red-50 text-red-900 text-sm p-4">
              {error}
            </div>
          )}

          {done && (
            <div className="mb-4 rounded-2xl border border-green-300 bg-green-50 p-4 sm:p-5 text-green-950" role="status">
              <h2 className="font-bold">
                {done.created.length} product{done.created.length === 1 ? "" : "s"} added
                {done.skipped.length ? `, ${done.skipped.length} skipped` : ""}.
              </h2>
              <p className="text-sm mt-1">Check them in the products list, then publish the ones that are ready.</p>
              {done.skipped.length > 0 && (
                <ul className="mt-3 text-sm list-disc pl-5">
                  {done.skipped.map((s) => (
                    <li key={s.line}>Line {s.line}{s.name ? ` (${s.name})` : ""}: {s.errors.join(" ")}</li>
                  ))}
                </ul>
              )}
              <div className="mt-4 flex flex-wrap gap-3">
                <Link href="/admin/products" className="px-4 py-2.5 rounded-xl bg-[#0284C7] hover:bg-[#0369A1] text-white text-sm font-semibold">
                  View products
                </Link>
                <button type="button" onClick={reset} className="px-4 py-2.5 rounded-xl border border-stone-300 bg-white text-stone-800 text-sm font-semibold">
                  Import another file
                </button>
              </div>
            </div>
          )}
        </div>

        {preview && (
          <section aria-labelledby="step3" className="bg-white border border-stone-200 rounded-2xl p-4 sm:p-5">
            <h2 id="step3" className="font-bold text-stone-900">3. Check the preview</h2>

            {preview.fatal.length > 0 ? (
              <ul role="alert" className="mt-3 rounded-xl border border-red-300 bg-red-50 text-red-900 text-sm p-4 list-disc pl-8">
                {preview.fatal.map((f, i) => <li key={i}>{f}</li>)}
              </ul>
            ) : (
              <>
                <p className="text-sm text-stone-700 mt-2" data-testid="import-summary">
                  {preview.counts.total} row{preview.counts.total === 1 ? "" : "s"}: {preview.counts.ok} OK, {preview.counts.warning} with
                  warnings, {preview.counts.error} with errors. Rows with errors are skipped; fix them in your file and import
                  them again later.
                  {preview.blankRowsSkipped > 0 && ` ${preview.blankRowsSkipped} empty row(s) ignored.`}
                  {preview.ignoredColumns.length > 0 && ` Columns not used: ${preview.ignoredColumns.join(", ")}.`}
                </p>

                <div
                  className="mt-3 overflow-x-auto border border-stone-200 rounded-xl"
                  role="region"
                  aria-label="Import preview table"
                  tabIndex={0}
                >
                  <table className="min-w-[860px] w-full text-sm text-left">
                    <caption className="sr-only">Each row of the file with its check result</caption>
                    <thead className="bg-stone-100 text-stone-800">
                      <tr>
                        <th scope="col" className="px-3 py-2 font-semibold">Line</th>
                        <th scope="col" className="px-3 py-2 font-semibold">Result</th>
                        <th scope="col" className="px-3 py-2 font-semibold">Name</th>
                        <th scope="col" className="px-3 py-2 font-semibold">Category</th>
                        <th scope="col" className="px-3 py-2 font-semibold">Price</th>
                        <th scope="col" className="px-3 py-2 font-semibold">MRP</th>
                        <th scope="col" className="px-3 py-2 font-semibold">Stock</th>
                        <th scope="col" className="px-3 py-2 font-semibold">What to know</th>
                      </tr>
                    </thead>
                    <tbody>
                      {preview.rows.map((r) => {
                        const st = LEVEL_STYLE[r.level];
                        return (
                          <tr key={r.line} className="border-t border-stone-200 align-top" data-level={r.level}>
                            <td className="px-3 py-2 text-stone-700">{r.line}</td>
                            <td className="px-3 py-2">
                              <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-xs font-bold ${st.cls}`}>
                                <st.Icon className="w-3 h-3" aria-hidden="true" /> {st.label}
                              </span>
                            </td>
                            <td className="px-3 py-2 text-stone-900 font-medium break-words max-w-[14rem]">{r.display.name || <em className="text-stone-600">(missing)</em>}</td>
                            <td className="px-3 py-2 text-stone-800">{r.display.category}</td>
                            <td className="px-3 py-2 text-stone-800">{r.display.price}</td>
                            <td className="px-3 py-2 text-stone-800">{r.display.mrp}</td>
                            <td className="px-3 py-2 text-stone-800">{r.display.stock}</td>
                            <td className="px-3 py-2 text-stone-800">
                              {r.errors.map((m, i) => <p key={`e${i}`} className="text-red-800">{m}</p>)}
                              {r.warnings.map((m, i) => <p key={`w${i}`} className="text-amber-900">{m}</p>)}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                <div className="mt-4 flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    onClick={onConfirm}
                    disabled={busy !== null || importable === 0}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#0284C7] hover:bg-[#0369A1] disabled:bg-stone-300 disabled:text-stone-700 text-white text-sm font-semibold"
                  >
                    {busy === "commit" && <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />}
                    {importable === 0 ? "Nothing to import" : `Add ${importable} product${importable === 1 ? "" : "s"}`}
                  </button>
                  <button type="button" onClick={reset} disabled={busy !== null} className="px-4 py-2.5 rounded-xl border border-stone-300 bg-white text-stone-800 text-sm font-semibold">
                    Cancel
                  </button>
                  <p className="text-xs text-stone-600">All rows are added together: if anything fails, none are saved.</p>
                </div>
              </>
            )}
          </section>
        )}
      </div>
    </AdminShell>
  );
}
