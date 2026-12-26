/** Code generators: supplier codes, batch numbers, part letters, rounding. */

/** Round half up to `dp` decimal places, safe against binary float noise: 1.005 at 2 dp → 1.01. */
export function roundTo(x: number, dp: number): number {
  if (!isFinite(x)) return 0;
  const f = Math.pow(10, dp);
  const r = Math.floor(Math.abs(x) * f + 0.5 + 1e-9) / f;
  const out = x < 0 ? -r : r;
  return out || 0;
}

/** Round to one decimal place: 1.568 → 1.6, 1.56 → 1.6. */
export function round1(x: number): number {
  return roundTo(x, 1);
}

/** Round to two decimal places. */
export function round2(x: number): number {
  return roundTo(x, 2);
}

/** Decimal places offered for chemical kg rounding (Tannery Masters → Batch numbering). */
export const ROUND_DP_OPTIONS = [0, 1, 2, 3, 4];

let roundingDp = 2;

/** Current chemical kg rounding: number of decimal places (default 2 = 0.01 kg). */
export function getRoundingDp(): number {
  return roundingDp;
}

/** Set the chemical kg rounding option (0–4 decimals). Any other value falls back to 2. */
export function setRoundingDp(dp: number | string | null | undefined): number {
  const n = Math.round(Number(dp));
  roundingDp = isFinite(n) && n >= 0 && n <= 4 ? n : 2;
  return roundingDp;
}

/** Round chemical kg with the selected option (default 2 decimals, half up). */
export function roundKg(x: number): number {
  return roundTo(x, roundingDp);
}

/** Step size for the selected decimals: 2 → "0.01", 0 → "1". */
export function kgStep(dp = roundingDp): string {
  return dp <= 0 ? "1" : (1 / Math.pow(10, dp)).toFixed(dp);
}

/** Short text for the selected decimals: 2 → "0.01 kg (2 decimals)". */
export function kgDpText(dp = roundingDp): string {
  if (dp <= 0) return "whole kg (0 decimals)";
  return `${kgStep(dp)} kg (${dp} decimal${dp === 1 ? "" : "s"})`;
}

/** Round to a whole number (rupees). */
export function round0(x: number): number {
  if (!isFinite(x)) return 0;
  return Math.round(x + Number.EPSILON);
}

/** Round up to a whole number. */
export function roundUp0(x: number): number {
  if (!isFinite(x)) return 0;
  return Math.ceil(x - 1e-9);
}

/** 0 → A, 25 → Z, 26 → AA … part letters for soaking dates of a lot. */
export function partLetter(index: number): string {
  let n = Math.max(0, Math.floor(index));
  let out = "";
  do {
    out = String.fromCharCode(65 + (n % 26)) + out;
    n = Math.floor(n / 26) - 1;
  } while (n >= 0);
  return out;
}

/** Bag count = roundup(qty / kg per bag); 0 when bag size is unknown. */
export function bagsFor(qtyKg: number, kgPerBag: number | null | undefined): number {
  const b = Number(kgPerBag) || 0;
  if (b <= 0 || !(qtyKg > 0)) return 0;
  return roundUp0(qtyKg / b);
}

/** Next batch number: prefix + running number, e.g. A513. */
export function nextBatchNumber(prefix: string, start: number, existingSeqs: number[]): { seq: number; batch_no: string } {
  const max = existingSeqs.length ? Math.max(...existingSeqs) : 0;
  const seq = Math.max(max, (Number(start) || 1) - 1) + 1;
  return { seq, batch_no: `${prefix || "A"}${seq}` };
}

const NAME_STOP_WORDS = new Set(["and", "co", "company", "pvt", "ltd", "limited", "the", "of", "&"]);

/** Initials from a supplier name: "GAFOOR TRADERS" → "GT", "M R Saleem Ahamed & Co" → "MRSA". */
export function supplierInitials(name: string): string {
  const words = (name || "")
    .toUpperCase()
    .replace(/[^A-Z0-9\s]/g, " ")
    .split(/\s+/)
    .filter(Boolean)
    .filter((w) => !NAME_STOP_WORDS.has(w.toLowerCase()));
  const letters = words.map((w) => w[0]).join("");
  return (letters || "SU").slice(0, 4);
}

/**
 * Suggest a supplier + chemical code. If the pair already exists, its code is returned.
 * Otherwise initials + running number for that prefix across all existing codes, e.g. GT-01.
 */
export function suggestSupplierCode(name: string, chemicalId: string, suppliers: { id: string; code?: string; name: string; chemical_id: string }[]): string {
  const cleanName = (name || "").trim().toUpperCase();
  const existing = suppliers.find((s) => (s.name || "").trim().toUpperCase() === cleanName && s.chemical_id === chemicalId);
  if (existing) return existing.code || existing.id;
  const prefix = supplierInitials(name);
  const nums = suppliers
    .map((s) => {
      const code = (s.code || s.id || "").toUpperCase();
      const m = new RegExp(`^${prefix}-(\\d+)$`).exec(code);
      return m ? Number(m[1]) : 0;
    })
    .filter((n) => n > 0);
  const next = (nums.length ? Math.max(...nums) : 0) + 1;
  return `${prefix}-${String(next).padStart(2, "0")}`;
}
