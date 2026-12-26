/**
 * Receipt date helpers. Old data can hold dates in DD-MM-YYYY or MM-DD-YYYY
 * text, and some ISO dates have day and month swapped. These helpers turn
 * every form into an ISO date (yyyy-mm-dd) and detect a swapped day/month.
 */
import { pad2 } from "./dates";

function isoIfValid(y: number, m: number, d: number): string {
  if (!(y >= 1900 && y <= 2200) || !(m >= 1 && m <= 12) || !(d >= 1 && d <= 31)) return "";
  const dt = new Date(y, m - 1, d, 12);
  if (dt.getFullYear() !== y || dt.getMonth() !== m - 1 || dt.getDate() !== d) return "";
  return `${y}-${pad2(m)}-${pad2(d)}`;
}

/**
 * Parse any date text to ISO.
 * - yyyy-mm-dd / yyyy/mm/dd (also with dots)
 * - dd-mm-yyyy / dd/mm/yyyy / dd.mm.yyyy — Indian day-first format, used on the sheets
 * - mm-dd-yyyy is accepted only when the second part is greater than 12
 * Returns "" when the text is not a valid date.
 */
export function parseAnyDate(raw: unknown): string {
  const t = String(raw ?? "").trim();
  if (!t) return "";
  let m = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/.exec(t);
  if (m) return isoIfValid(Number(m[1]), Number(m[2]), Number(m[3]));
  m = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})$/.exec(t);
  if (!m) return "";
  let year = Number(m[3]);
  if (year < 100) year += 2000;
  const a = Number(m[1]);
  const b = Number(m[2]);
  if (a > 12 && b <= 12) return isoIfValid(year, b, a);
  if (b > 12 && a <= 12) return isoIfValid(year, a, b);
  // Ambiguous (both 1–12): the sheets are day-first (DD-MM-YYYY).
  return isoIfValid(year, b, a) || isoIfValid(year, a, b);
}

/** Swap day and month of an ISO date. "2026-10-09" → "2026-09-10". Returns "" when not valid. */
export function swapDayMonth(iso: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso ?? "").trim());
  if (!m) return "";
  return isoIfValid(Number(m[1]), Number(m[3]), Number(m[2]));
}

/** True when the text is already an ISO date. */
export function isIsoDate(s: unknown): boolean {
  return typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s);
}
