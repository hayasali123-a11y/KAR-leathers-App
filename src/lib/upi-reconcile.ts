/**
 * UPI / bank statement reconciliation.
 *
 * Paste the credit rows of a UPI/bank statement (CSV or copied from a sheet)
 * and the app matches each credit against what was already recorded in the
 * books (sales, token sales, income entries). Whatever the bank received but
 * the books did not is listed for one-tap recording; ignored rows can be saved
 * as keyword rules so recurring non-sales (rent refunds, partner deposits…)
 * are skipped automatically next time.
 */
import { SETTING_KEYS, pushSharedSetting } from "@/lib/settings-sync";
import { localDay } from "@/lib/format";

export type BankTx = { id: string; date: string; description: string; ref?: string; amount: number };

/** What the books already hold that could correspond to a bank credit. */
export type RecordedUpi = {
  kind: "sale" | "token" | "income";
  id: string;
  label: string;
  amount: number;
  date: string; // YYYY-MM-DD
  method: string;
  ref?: string | null;
};

export type MatchRule = { keyword: string; action: "ignore" | "income"; category?: string };

const RULES_KEY = SETTING_KEYS.upiMatchRules;

export function loadMatchRules(): MatchRule[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(RULES_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? (parsed as MatchRule[]) : [];
  } catch {
    return [];
  }
}

/** Save match rules locally + publish to every device (admin). */
export async function saveMatchRules(rules: MatchRule[]): Promise<boolean> {
  if (typeof window !== "undefined") {
    try { window.localStorage.setItem(RULES_KEY, JSON.stringify(rules)); } catch { /* ignore */ }
  }
  try { return await pushSharedSetting(RULES_KEY, rules); } catch { return false; }
}

/** First rule whose keyword appears in the description (case-insensitive). */
export function ruleFor(tx: BankTx, rules: MatchRule[]): MatchRule | null {
  const desc = tx.description.toLowerCase();
  for (const r of rules) {
    if (r.keyword && desc.includes(r.keyword.toLowerCase())) return r;
  }
  return null;
}

/* ------------------------------- date parsing ------------------------------ */

const MONTHS: Record<string, number> = {
  jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5, jul: 6, aug: 7, sep: 8, sept: 8, oct: 9, nov: 10, dec: 11,
};

/** Accepts 01/02/2026, 01-02-2026, 2026-02-01, "01 Feb 2026", "Feb 1, 2026". */
export function parseDateLoose(s: string): string | null {
  const v = String(s ?? "").trim();
  if (!v) return null;
  let m = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/.exec(v);
  if (m) return iso(+m[1], +m[2], +m[3]);
  m = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})/.exec(v);
  if (m) {
    const [, a, b, yRaw] = m;
    let d = +a, mo = +b;
    // Indian statements are day-first; if month > 12 the row was month-first.
    if (mo > 12 && d <= 12) { const t = d; d = mo; mo = t; }
    const y = +yRaw < 100 ? 2000 + +yRaw : +yRaw;
    return iso(y, mo, d);
  }
  m = /^(\d{1,2})\s*[-\s]?\s*([a-z]{3,4})[a-z]*\s*[-,\s]?\s*(\d{2,4})/i.exec(v);
  if (m) {
    const mo = MONTHS[m[2].toLowerCase()];
    if (mo !== undefined) {
      const y = +m[3] < 100 ? 2000 + +m[3] : +m[3];
      return iso(y, mo + 1, +m[1]);
    }
  }
  m = /^([a-z]{3,4})[a-z]*\s*(\d{1,2})\s*[-,\s]?\s*(\d{2,4})/i.exec(v);
  if (m) {
    const mo = MONTHS[m[1].toLowerCase()];
    if (mo !== undefined) {
      const y = +m[3] < 100 ? 2000 + +m[3] : +m[3];
      return iso(y, mo + 1, +m[2]);
    }
  }
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? null : localDay(d);
}

const iso = (y: number, m: number, d: number) => `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;

/* ------------------------------ statement paste ----------------------------- */

const splitRow = (line: string): string[] => {
  // Pick the delimiter that appears most (tab / comma / semicolon / pipe).
  const counts = ["\t", ",", ";", "|"].map((d) => ({ d, n: line.split(d).length - 1 }));
  counts.sort((a, b) => b.n - a.n);
  const delim = counts[0].n > 0 ? counts[0].d : ",";
  const out: string[] = [];
  let cur = "";
  let quoted = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (c === '"') { quoted = !quoted; continue; }
    if (c === delim && !quoted) { out.push(cur); cur = ""; continue; }
    cur += c;
  }
  out.push(cur);
  return out.map((s) => s.trim());
};

const toAmount = (s: string): number | null => {
  let v = String(s ?? "").replace(/[₹,\s]/g, "").trim();
  let neg = /dr\.?$|debit$/i.test(v);
  v = v.replace(/(cr|dr)\.?$/i, "").replace(/debit$/i, "").trim();
  if (/^\(.*\)$/.test(v)) { neg = true; v = v.slice(1, -1); }
  if (v.endsWith("-")) { neg = true; v = v.slice(0, -1); }
  const n = Number(v);
  if (!Number.isFinite(n)) return null;
  return neg ? -Math.abs(n) : n;
};

/**
 * Parse pasted statement text into credit rows. Debits and unparseable rows
 * are skipped — only money that arrived can be reconciled.
 * With `keepDebits`, debits are returned as negative amounts instead.
 */
export function parseStatement(text: string, keepDebits = false): BankTx[] {
  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  if (!lines.length) return [];
  const rows = lines.map(splitRow);

  // Header row: find the date / description / amount / reference columns.
  let dateIdx = -1, descIdx = -1, amtIdx = -1, refIdx = -1, creditIdx = -1, debitIdx = -1, typeIdx = -1;
  const header = rows[0].map((c) => c.toLowerCase());
  const find = (re: RegExp) => header.findIndex((c) => re.test(c));
  if (header.some((c) => /date|value\s*dt/.test(c))) {
    dateIdx = find(/date|value\s*dt/);
    creditIdx = find(/credit|paid\s*in|deposit/);
    debitIdx = find(/debit|paid\s*out|withdrawal/);
    typeIdx = find(/type|dr\/cr|cr\/dr/);
    amtIdx = find(/amount|transaction\s*amount/);
    descIdx = find(/narration|description|particular|details|remarks|to\/from|payee/);
    refIdx = find(/ref|utr|txn|cheque|chq/);
    rows.shift();
  }
  const out: BankTx[] = [];
  rows.forEach((cells, i) => {
    if (cells.length < 2) return;
    let date: string | null = null;
    let desc = "";
    let amount: number | null = null;
    let ref: string | undefined;
    if (dateIdx >= 0) {
      date = parseDateLoose(cells[dateIdx]);
      const direction = typeIdx >= 0 ? cells[typeIdx]?.toLowerCase() : "";
      if (creditIdx >= 0 && toAmount(cells[creditIdx]) !== null) amount = Math.abs(toAmount(cells[creditIdx])!);
      if (debitIdx >= 0 && toAmount(cells[debitIdx]) !== null) amount = -Math.abs(toAmount(cells[debitIdx])!);
      if (amount === null && amtIdx >= 0) amount = toAmount(cells[amtIdx]);
      if (amount !== null && typeIdx >= 0 && /\bdr\b|debit/i.test(direction)) amount = -Math.abs(amount);
      if (amount !== null && typeIdx >= 0 && /\bcr\b|credit/i.test(direction)) amount = Math.abs(amount);
      if (amount === null) {
        for (let c = 0; c < cells.length; c++) {
          if (c === dateIdx) continue;
          const n = toAmount(cells[c]);
          if (n !== null && n !== 0) { amount = n; break; }
        }
      }
      desc = (descIdx >= 0 ? cells[descIdx] : "") || "";
      ref = refIdx >= 0 && cells[refIdx] ? cells[refIdx] : undefined;
    } else {
      // No header: date is whichever cell parses as a date, amount the
      // currency-looking number, description the longest remaining text.
      let amountCell = -1;
      for (let c = 0; c < cells.length; c++) {
        if (date === null && parseDateLoose(cells[c])) { date = parseDateLoose(cells[c]); continue; }
        const n = toAmount(cells[c]);
        if (n !== null && n !== 0) { amount = n; amountCell = c; }
      }
      desc = cells.filter((_, c) => c !== amountCell).sort((a, b) => b.length - a.length)[0] ?? "";
    }
    if (!date || amount === null || amount === 0) return; // unparseable
    if (amount < 0 && !keepDebits) return; // debit
    if (!desc && ref) desc = ref;
    const id = typeof crypto !== "undefined" && crypto.randomUUID ? crypto.randomUUID() : `tx-${Date.now()}-${out.length}-${i}`;
    out.push({ id, date, description: desc || "(no description)", ref, amount });
  });
  return out;
}

/**
 * Candidate recorded rows for a bank credit, best first.
 * Pass 1 — same amount (₹0.01 tolerance), dated within a ±4-day settlement window, nearest date first.
 * Pass 2 — near amounts (±₹10, rounding/fee differences), same window; these show the difference.
 */
export function candidateMatches(tx: BankTx, recorded: RecordedUpi[], tolerance = 0, windowDays = 4): RecordedUpi[] {
  const t = new Date(`${tx.date}T00:00:00`).getTime();
  const txRef = String(tx.ref ?? "").replace(/\D/g, "");
  const scored = recorded
    .map((r) => ({ r, diff: Math.abs(r.amount - tx.amount), d: Math.abs(new Date(`${r.date}T00:00:00`).getTime() - t), ref: !!txRef && txRef === String(r.ref ?? "").replace(/\D/g, "") }))
    .filter((x) => x.ref || x.d <= windowDays * 86_400_000)
    .filter((x) => x.ref || x.diff <= (tolerance || 0.01));
  scored.sort((a, b) => Number(b.ref) - Number(a.ref) || (a.diff - b.diff) || (a.d - b.d));
  return scored.map((x) => x.r);
}

/** Amount + date summary shown under a matched/near row. */
export const amountDiff = (tx: BankTx, r: RecordedUpi) => Number((r.amount - tx.amount).toFixed(2));

/** Group debits+credits parsed with parseStatementDebits into review rows. */
export type DebitReview = { tx: BankTx; note: string };

/**
 * Detect bank charges / debits worth showing: small round-off debits (SMS/
 * ledger fees) and any debit containing common charge keywords.
 */
export function notableDebits(txs: BankTx[]): DebitReview[] {
  const kw = /charge|fee|chrg|sms|gst|imps.*chg|neft.*chg|annual|amc|penal|interest debited|commission/i;
  return txs
    .filter((t) => t.amount < 0)
    .filter((t) => kw.test(t.description) || Math.abs(t.amount) <= 100)
    .map((t) => ({ tx: { ...t, amount: Math.abs(t.amount) }, note: kw.test(t.description) ? "Bank charge / fee" : "Small debit" }));
}
