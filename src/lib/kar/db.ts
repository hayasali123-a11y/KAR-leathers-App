/** JSON + CSV export helpers and a safe CSV parser for the Form 12 worker import. */
import { getRoundingDp } from "./codes";

export function csvEscape(v: unknown): string {
  if (v === null || v === undefined) return "";
  const s = typeof v === "object" ? JSON.stringify(v) : String(v);
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function toCsv(rows: Record<string, unknown>[], columns?: { key: string; label: string }[]): string {
  const cols = columns ?? (rows.length ? Object.keys(rows[0]).map((k) => ({ key: k, label: k })) : []);
  const head = cols.map((c) => csvEscape(c.label)).join(",");
  const body = rows.map((r) => cols.map((c) => csvEscape(r[c.key])).join(",")).join("\r\n");
  return `${head}\r\n${body}`;
}

export function downloadText(filename: string, text: string, mime = "text/csv;charset=utf-8") {
  if (typeof document === "undefined") return;
  // BOM helps Excel read Tamil / rupee text correctly
  const blob = new Blob([mime.startsWith("text/csv") ? "\uFEFF" + text : text], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

export function downloadCsv(filename: string, rows: Record<string, unknown>[], columns?: { key: string; label: string }[]) {
  downloadText(filename.endsWith(".csv") ? filename : `${filename}.csv`, toCsv(rows, columns));
}

export function downloadJson(filename: string, data: unknown) {
  downloadText(filename, JSON.stringify(data, null, 2), "application/json");
}

/** Parse CSV text into objects keyed by the (trimmed) header names. Handles quoted cells. */
export function parseCsv(text: string): Record<string, string>[] {
  const clean = (text || "").replace(/^\uFEFF/, "").replace(/\r\n/g, "\n").replace(/\r/g, "\n");
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i];
    if (quoted) {
      if (ch === '"') {
        if (clean[i + 1] === '"') {
          cell += '"';
          i++;
        } else quoted = false;
      } else cell += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ",") {
      row.push(cell);
      cell = "";
    } else if (ch === "\n") {
      row.push(cell);
      cell = "";
      if (row.some((c) => c.trim() !== "")) rows.push(row);
      row = [];
    } else cell += ch;
  }
  row.push(cell);
  if (row.some((c) => c.trim() !== "")) rows.push(row);
  if (rows.length < 2) return [];
  const headers = rows[0].map((h) => h.trim().toLowerCase().replace(/[\s./-]+/g, "_").replace(/[^a-z0-9_]/g, ""));
  return rows.slice(1).map((r) => {
    const o: Record<string, string> = {};
    headers.forEach((h, i) => (o[h] = (r[i] ?? "").trim()));
    return o;
  });
}

/** Formatting helpers shared by screens. */
export const fmtNum = (n: number | null | undefined, dp = 2) => {
  if (n === null || n === undefined || !isFinite(Number(n))) return "";
  const x = Number(n);
  return x.toLocaleString("en-IN", { minimumFractionDigits: dp, maximumFractionDigits: dp });
};

export const fmtKg = (n: number | null | undefined, dp = 1) => fmtNum(n, dp);

/** Format chemical kg with the selected rounding option (default 2 decimals). */
export const fmtChem = (n: number | null | undefined, dp = getRoundingDp()) => fmtNum(n, dp);

export const fmtRs = (n: number | null | undefined) => (n === null || n === undefined || !isFinite(Number(n)) ? "" : Number(n).toLocaleString("en-IN", { maximumFractionDigits: 0 }));

/** Parse a numeric input; empty → 0. */
export const num = (v: unknown): number => {
  if (v === null || v === undefined || v === "") return 0;
  const n = Number(v);
  return isFinite(n) ? n : 0;
};
