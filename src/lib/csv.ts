/**
 * Small CSV helpers (RFC 4180 style) with the quirks Excel produces: UTF-8 BOM, CRLF / CR line endings,
 * quoted cells with commas, quotes ("") and line breaks, and ";"-separated files from some regional settings.
 * No dependencies; pure functions so they are unit-testable.
 */

export class CsvError extends Error {}

/** Parses CSV text into rows of cells. Rows that are completely empty (blank lines, ",,,,") are dropped. */
export function parseCsv(input: string, delimiter?: string): string[][] {
  const text = input.charCodeAt(0) === 0xfeff ? input.slice(1) : input;
  if (text.includes("\u0000")) throw new CsvError("This file does not look like a text CSV file.");
  const delim = delimiter || detectDelimiter(text);

  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let inQuotes = false;
  let cellWasQuoted = false;

  const endCell = () => {
    row.push(cell);
    cell = "";
    cellWasQuoted = false;
  };
  const endRow = () => {
    endCell();
    if (row.some((c) => c.trim() !== "")) rows.push(row);
    row = [];
  };

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          cell += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        cell += ch;
      }
      continue;
    }
    if (ch === '"' && cell === "" && !cellWasQuoted) {
      inQuotes = true;
      cellWasQuoted = true;
    } else if (ch === delim) {
      endCell();
    } else if (ch === "\r") {
      if (text[i + 1] === "\n") i++;
      endRow();
    } else if (ch === "\n") {
      endRow();
    } else {
      cell += ch;
    }
  }
  if (inQuotes) throw new CsvError("A quoted cell is never closed (a \" is missing). Check the file in Excel and save it again.");
  if (cell !== "" || row.length > 0 || cellWasQuoted) endRow();
  return rows;
}

/** "," unless the header line clearly uses ";" or a tab (Excel in some regions). */
function detectDelimiter(text: string): string {
  let header = "";
  let inQuotes = false;
  for (const ch of text) {
    if (ch === '"') inQuotes = !inQuotes;
    if (!inQuotes && (ch === "\n" || ch === "\r")) break;
    header += ch;
  }
  const count = (c: string) => header.split(c).length - 1;
  const commas = count(",");
  const semis = count(";");
  const tabs = count("\t");
  if (tabs > commas && tabs >= semis) return "\t";
  if (semis > commas) return ";";
  return ",";
}

/** True when a spreadsheet would treat the text as a formula. */
export function startsLikeFormula(value: string): boolean {
  return /^[=+\-@\t\r]/.test(value);
}

/**
 * Escapes one cell for CSV output. Text that a spreadsheet could run as a formula (starts with = + - @ or a
 * tab / CR) gets a leading apostrophe so it opens as plain text; numbers pass through untouched.
 */
export function csvCell(value: unknown): string {
  if (value === null || value === undefined) return "";
  if (typeof value === "number") return Number.isFinite(value) ? String(value) : "";
  let s = String(value);
  if (startsLikeFormula(s)) s = "'" + s;
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/** Builds a CSV file body (CRLF, with a UTF-8 BOM so Excel reads Tamil / accents correctly). */
export function toCsv(rows: unknown[][]): string {
  return "﻿" + rows.map((r) => r.map(csvCell).join(",")).join("\r\n") + "\r\n";
}
