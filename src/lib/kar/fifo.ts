/** FIFO chemical batch register, stock-limit (\"No stock\") logic, shortages and monthly stock ledger. */
import { roundKg } from "./codes";
import { addDays, fmtDate, monthEnd, monthStart, prevMonth } from "./dates";
import type { Chemical, ManualIssue, OpeningStock, Receipt } from "./types";
import type { Demand } from "./recipe";

const EPS = 1e-6;

export type StockStatus = "Not yet received" | "Not started" | "In use" | "Finished";

export interface StockBatch {
  key: string;
  chemical_id: string;
  type: "opening" | "receipt";
  ref_id: string;
  label: string;
  receipt_date: string;
  supplier_code: string;
  supplier_name: string;
  qty: number;
  kg_per_bag: number | null;
  bags: number | null;
  used: number;
  balance: number;
  bags_left: number | null;
  bag_in_use: string;
  first_used_on: string | null;
  empty_on: string | null;
  status: StockStatus;
  fifo_order: number;
  allocations: { date: string; kg: number; ref: string }[];
}

export interface ShortageEvent {
  date: string;
  kg: number;
  batch_no: string;
  stage_label: string;
  kind: "batch" | "demand" | "manual";
  ref: string;
  remark?: string;
}

export interface Shortage {
  chemical_id: string;
  kg_not_taken: number;
  days: string[];
  first_day: string;
  last_day: string;
  stock_again_from: string | null;
  remark: string;
  events: ShortageEvent[];
}

export interface DemandAllocation {
  stock_key: string;
  label: string;
  kg: number;
  supplier_code: string;
}

export interface FifoResult {
  asOf: string;
  batchesByChem: Map<string, StockBatch[]>;
  /** demand key → stock batches it was taken from (only when the full need was taken) */
  allocationsByDemand: Map<string, DemandAllocation[]>;
  takenByDemand: Map<string, number>;
  shortByDemand: Map<string, number>;
  takenByManual: Map<string, number>;
  shortByManual: Map<string, number>;
  shortages: Map<string, Shortage>;
}

export interface FifoInput {
  chemicals: Pick<Chemical, "id" | "name">[];
  openingStock: OpeningStock[];
  receipts: Receipt[];
  manualIssues: ManualIssue[];
  demands: Demand[];
  asOf: string;
}

function openingArrival(o: OpeningStock): string {
  return o.start_date || "0000-01-01";
}

function buildStockBatches(input: FifoInput): Map<string, StockBatch[]> {
  const map = new Map<string, StockBatch[]>();
  for (const c of input.chemicals) map.set(c.id, []);
  const ensure = (chem: string) => {
    if (!map.has(chem)) map.set(chem, []);
    return map.get(chem)!;
  };
  // Opening stock first (one per chemical)
  for (const o of input.openingStock) {
    const qty = Number(o.stock_on_start) || 0;
    if (!(qty > 0)) continue;
    ensure(o.chemical_id).push({
      key: `opening|${o.chemical_id}`,
      chemical_id: o.chemical_id,
      type: "opening",
      ref_id: o.id,
      label: (o.opening_batch_no || "").trim() || "Opening",
      receipt_date: openingArrival(o),
      supplier_code: o.supplier_code || "",
      supplier_name: o.supplier_name || "",
      qty,
      kg_per_bag: Number(o.kg_per_bag) > 0 ? Number(o.kg_per_bag) : null,
      bags: null,
      used: 0,
      balance: qty,
      bags_left: null,
      bag_in_use: "",
      first_used_on: null,
      empty_on: null,
      status: "Not started",
      fifo_order: 0,
      allocations: [],
    });
  }
  const rs = [...input.receipts].sort(
    (a, b) => (a.date || "").localeCompare(b.date || "") || (a.created_at || "").localeCompare(b.created_at || "") || a.id.localeCompare(b.id),
  );
  for (const r of rs) {
    const qty = Number(r.qty_kg) || 0;
    if (!(qty > 0)) continue;
    const kpb = Number(r.kg_per_bag) > 0 ? Number(r.kg_per_bag) : null;
    ensure(r.chemical_id).push({
      key: `receipt|${r.id}`,
      chemical_id: r.chemical_id,
      type: "receipt",
      ref_id: r.id,
      label: (r.chemical_batch_no || "").trim() || "—",
      receipt_date: r.date,
      supplier_code: r.supplier_code || "",
      supplier_name: r.supplier_name || "",
      qty,
      kg_per_bag: kpb,
      bags: kpb ? Math.ceil(qty / kpb - 1e-9) : null,
      used: 0,
      balance: qty,
      bags_left: kpb ? Math.ceil(qty / kpb - 1e-9) : null,
      bag_in_use: "",
      first_used_on: null,
      empty_on: null,
      status: "Not started",
      fifo_order: 0,
      allocations: [],
    });
  }
  for (const list of map.values()) list.forEach((b, i) => (b.fifo_order = i + 1));
  return map;
}

/**
 * Run FIFO up to `asOf` (inclusive).
 * - A chemical is only taken from stock that has arrived on or before the usage date.
 * - A batch need is taken in full or not at all ("No stock"): when available arrived
 *   stock is less than the need, nothing is taken and the quantity is recorded as a shortage.
 * - One day's need can be split across batches (old > new) when a batch ends mid-day.
 * - Manual issues take whatever arrived stock is available; any remainder is a shortage.
 */
export function runFifo(input: FifoInput): FifoResult {
  const { asOf } = input;
  const batchesByChem = buildStockBatches(input);
  const allocationsByDemand = new Map<string, DemandAllocation[]>();
  const takenByDemand = new Map<string, number>();
  const shortByDemand = new Map<string, number>();
  const takenByManual = new Map<string, number>();
  const shortByManual = new Map<string, number>();
  const shortageEvents = new Map<string, ShortageEvent[]>();

  type Event = {
    kind: "demand" | "manual";
    date: string;
    ref: string;
    chemical_id: string;
    qty: number;
    seq: number;
    demand?: Demand;
    manual?: ManualIssue;
  };
  const events: Event[] = [];
  let seq = 0;
  for (const d of input.demands) {
    if (!d.date || d.date > asOf) continue;
    events.push({ kind: "demand", date: d.date, ref: d.key, chemical_id: d.chemical_id, qty: Math.max(0, Number(d.qty) || 0), seq: seq++, demand: d });
  }
  for (const m of input.manualIssues) {
    if (!m.date || m.date > asOf) continue;
    events.push({ kind: "manual", date: m.date, ref: m.id, chemical_id: m.chemical_id, qty: Math.max(0, Number(m.qty_kg) || 0), seq: seq++, manual: m });
  }
  events.sort((a, b) => a.date.localeCompare(b.date) || (a.kind === b.kind ? a.seq - b.seq : a.kind === "demand" ? -1 : 1));

  const addShortage = (e: Event, kg: number) => {
    if (!(kg > EPS)) return;
    if (!shortageEvents.has(e.chemical_id)) shortageEvents.set(e.chemical_id, []);
    shortageEvents.get(e.chemical_id)!.push({
      date: e.date,
      kg: roundKg(kg),
      batch_no: e.demand?.batch_no ?? "Manual issue",
      stage_label: e.demand?.stage_label ?? e.manual?.reason ?? "",
      kind: e.kind === "demand" ? "batch" : "manual",
      ref: e.ref,
      remark: e.manual?.reason,
    });
  };

  const consume = (list: StockBatch[], e: Event, need: number, allOrNothing: boolean): { taken: number; allocs: DemandAllocation[] } => {
    // available arrived stock in FIFO order
    let available = 0;
    for (const b of list) {
      if (b.receipt_date <= e.date && b.balance > EPS) available += b.balance;
    }
    if (allOrNothing && available + EPS < need) return { taken: 0, allocs: [] };
    let left = allOrNothing ? need : Math.min(need, available);
    const taken = left;
    const allocs: DemandAllocation[] = [];
    for (const b of list) {
      if (left <= EPS) break;
      if (b.receipt_date > e.date || b.balance <= EPS) continue;
      const take = Math.min(left, b.balance);
      b.used += take;
      b.balance -= take;
      if (b.balance < EPS) b.balance = 0;
      left -= take;
      if (!b.first_used_on) b.first_used_on = e.date;
      if (b.balance <= EPS) b.empty_on = e.date;
      b.allocations.push({ date: e.date, kg: roundKg(take), ref: e.ref });
      allocs.push({ stock_key: b.key, label: b.label, kg: take, supplier_code: b.supplier_code });
    }
    // merge allocations that come from the same stock batch (a single event never repeats one)
    return { taken, allocs };
  };

  for (const e of events) {
    if (!(e.qty > EPS)) continue;
    const list = batchesByChem.get(e.chemical_id) ?? [];
    if (e.kind === "demand") {
      const res = consume(list, e, e.qty, true);
      if (res.taken > 0) {
        takenByDemand.set(e.ref, roundKg(res.taken));
        allocationsByDemand.set(e.ref, res.allocs);
      } else {
        shortByDemand.set(e.ref, roundKg(e.qty));
        addShortage(e, e.qty);
      }
    } else {
      const res = consume(list, e, e.qty, false);
      if (res.taken > 0) takenByManual.set(e.ref, roundKg(res.taken));
      const short = e.qty - res.taken;
      if (short > EPS) {
        shortByManual.set(e.ref, roundKg(short));
        addShortage(e, short);
      }
    }
  }

  // Final status of every stock batch
  for (const list of batchesByChem.values()) {
    for (const b of list) {
      if (b.kg_per_bag) {
        const bags = Math.ceil(b.qty / b.kg_per_bag - 1e-9);
        b.bags = bags;
        const fullyUsedBags = Math.floor((b.used + EPS) / b.kg_per_bag);
        b.bags_left = Math.max(0, bags - fullyUsedBags);
        b.bag_in_use = b.balance > EPS && bags > 0 ? `Bag ${Math.min(bags, fullyUsedBags + 1)} of ${bags}` : "";
      } else {
        b.bags = null;
        b.bags_left = null;
        b.bag_in_use = "";
      }
      if (b.receipt_date > asOf) b.status = "Not yet received";
      else if (b.balance <= EPS) b.status = "Finished";
      else if (b.used <= EPS) b.status = "Not started";
      else b.status = "In use";
    }
  }

  // Shortages aggregated per chemical
  const shortages = new Map<string, Shortage>();
  for (const [chem, evs] of shortageEvents) {
    const sorted = evs.sort((a, b) => a.date.localeCompare(b.date));
    const days = [...new Set(sorted.map((e) => e.date))].sort();
    const first = days[0];
    const last = days[days.length - 1];
    const kg = roundKg(sorted.reduce((a, e) => a + e.kg, 0));
    // stock again from = earliest arrival date after the last shortage day
    let again: string | null = null;
    for (const b of batchesByChem.get(chem) ?? []) {
      if (b.receipt_date > last && b.receipt_date !== "0000-01-01" && b.qty > 0) {
        if (!again || b.receipt_date < again) again = b.receipt_date;
      }
    }
    const remark = `NOT TAKEN – no stock from ${fmtDate(first)} to ${fmtDate(last)} (${days.length} day(s), ${kg} kg not taken)`;
    shortages.set(chem, {
      chemical_id: chem,
      kg_not_taken: kg,
      days,
      first_day: first,
      last_day: last,
      stock_again_from: again,
      remark,
      events: sorted,
    });
  }

  return { asOf, batchesByChem, allocationsByDemand, takenByDemand, shortByDemand, takenByManual, shortByManual, shortages };
}

/** Text for the process sheet "Chemical Batch No" cell: "85 > 86" when the need hands over. */
export function allocationLabel(allocs: DemandAllocation[] | undefined): string {
  if (!allocs || allocs.length === 0) return "";
  const labels: string[] = [];
  for (const a of allocs) {
    const l = a.label;
    if (!labels.includes(l)) labels.push(l);
  }
  return labels.join(" > ");
}

/** Supplier codes used for a need; empty when nothing was taken. */
export function allocationSupplier(allocs: DemandAllocation[] | undefined): string {
  if (!allocs || allocs.length === 0) return "";
  const codes: string[] = [];
  for (const a of allocs) if (a.supplier_code && !codes.includes(a.supplier_code)) codes.push(a.supplier_code);
  return codes.join(" / ");
}

function sumTaken(taken: Map<string, number>, isManual = false): number {
  let s = 0;
  for (const v of taken.values()) s += v;
  return s;
}

/** Taken quantity per chemical for demands and manual issues dated between from and to (inclusive). */
export function takenBetween(
  fifo: FifoResult,
  demands: Demand[],
  manualIssues: ManualIssue[],
  from: string,
  to: string,
): Map<string, { batch: number; manual: number }> {
  const out = new Map<string, { batch: number; manual: number }>();
  const ensure = (c: string) => {
    if (!out.has(c)) out.set(c, { batch: 0, manual: 0 });
    return out.get(c)!;
  };
  for (const d of demands) {
    if (d.date < from || d.date > to) continue;
    const t = fifo.takenByDemand.get(d.key);
    if (t) ensure(d.chemical_id).batch += t;
  }
  for (const m of manualIssues) {
    if (m.date < from || m.date > to) continue;
    const t = fifo.takenByManual.get(m.id);
    if (t) ensure(m.chemical_id).manual += t;
  }
  return out;
}

function stockIn(chemical_id: string, openingStock: OpeningStock[], receipts: Receipt[], from: string, to: string) {
  let openingAdded = 0;
  let received = 0;
  for (const o of openingStock) {
    if (o.chemical_id !== chemical_id) continue;
    const qty = Number(o.stock_on_start) || 0;
    if (!(qty > 0)) continue;
    const d = openingArrival(o);
    if (d >= from && d <= to) openingAdded += qty;
  }
  for (const r of receipts) {
    if (r.chemical_id !== chemical_id) continue;
    if (r.date >= from && r.date <= to) received += Number(r.qty_kg) || 0;
  }
  return { openingAdded, received };
}

export interface ChemLedgerRow {
  chemical_id: string;
  name: string;
  opening: number;
  opening_in_month: number;
  receipts: number;
  issued_batches: number;
  issued_manual: number;
  closing: number;
  min_level: number;
  status: "OK" | "LOW" | "NEGATIVE";
  last_purchase_date: string | null;
  last_rate: number | null;
  last_supplier: string;
}

/**
 * Monthly stock ledger. Opening = previous month closing. Closing is computed with the
 * same FIFO rules (only arrived stock is taken), as of min(asOf, month end).
 */
export function buildStockLedger(
  month: string,
  chemicals: (Pick<Chemical, "id" | "name" | "min_level"> & { sort_order?: number })[],
  openingStock: OpeningStock[],
  receipts: Receipt[],
  manualIssues: ManualIssue[],
  demands: Demand[],
  asOf: string,
): ChemLedgerRow[] {
  const mStart = monthStart(month);
  const mEnd = monthEnd(month);
  const prevEnd = addDays(mStart, -1);
  const openCut = prevEnd < asOf ? prevEnd : asOf;
  const cut = mEnd < asOf ? mEnd : asOf;
  const base = { chemicals: chemicals as Pick<Chemical, "id" | "name">[], openingStock, receipts, manualIssues, demands };
  const fifoOpen = runFifo({ ...base, asOf: openCut });
  const fifo = runFifo({ ...base, asOf: cut });
  const openTaken = takenBetween(fifoOpen, demands, manualIssues, "0000-01-01", openCut);
  const period = cut >= mStart ? takenBetween(fifo, demands, manualIssues, mStart, cut) : new Map<string, { batch: number; manual: number }>();
  const openingStockIn = cut >= mStart ? stockIn("", openingStock, receipts, mStart, cut) : { openingAdded: 0, received: 0 };

  const rows = chemicals.map((c) => {
    const inOpen = stockIn(c.id, openingStock, receipts, "0000-01-01", openCut);
    const inPeriod = cut >= mStart ? stockIn(c.id, openingStock, receipts, mStart, cut) : { openingAdded: 0, received: 0 };
    const openTakenChem = openTaken.get(c.id) ?? { batch: 0, manual: 0 };
    const opening = roundKg(inOpen.openingAdded + inOpen.received - openTakenChem.batch - openTakenChem.manual);
    const per = period.get(c.id) ?? { batch: 0, manual: 0 };
    const closing = roundKg(opening + inPeriod.openingAdded + inPeriod.received - per.batch - per.manual);
    // "Last purchase" is the latest receipt up to the report date (as shown on the sheets), not only this month.
    const mine = receipts
      .filter((r) => r.chemical_id === c.id && r.date <= asOf)
      .sort((a, b) => (a.date || "").localeCompare(b.date || "") || (a.created_at || "").localeCompare(b.created_at || "") || a.id.localeCompare(b.id));
    const last = mine[mine.length - 1];
    const min_level = Number(c.min_level) || 0;
    // Zero stock with no minimum level is OK (same as the ledger sheets); LOW needs a real minimum.
    const status: ChemLedgerRow["status"] = closing < -EPS ? "NEGATIVE" : min_level > 0 && closing <= min_level + EPS ? "LOW" : "OK";
    return {
      chemical_id: c.id,
      name: c.name,
      opening,
      opening_in_month: roundKg(inPeriod.openingAdded),
      receipts: roundKg(inPeriod.received),
      issued_batches: roundKg(per.batch),
      issued_manual: roundKg(per.manual),
      closing,
      min_level,
      status,
      last_purchase_date: last?.date ?? null,
      last_rate: last ? Number(last.rate_per_kg) || 0 : null,
      last_supplier: last ? String(last.supplier_name || "").trim() : "",
    };
    void openingStockIn;
  });
  rows.sort((a, b) => (chemicals.find((c) => c.id === a.chemical_id)?.sort_order ?? 0) - (chemicals.find((c) => c.id === b.chemical_id)?.sort_order ?? 0) || a.name.localeCompare(b.name));
  return rows;
}

/** Daily closing stock for one chemical in a month (Ledger Detail). */
export function chemicalDailyMovement(
  month: string,
  chemical_id: string,
  opening: number,
  receipts: Receipt[],
  manualIssues: ManualIssue[],
  demandDates: Map<string, { date: string; chemical_id: string; qty: number }[]>,
  fifo: FifoResult,
  asOf: string,
) {
  const mStart = monthStart(month);
  const mEnd = monthEnd(month);
  const cut = mEnd < asOf ? mEnd : asOf;
  const days = new Map<string, { date: string; receipts: number; batch: number; manual: number; closing: number }>();
  const ensure = (d: string) => {
    if (!days.has(d)) days.set(d, { date: d, receipts: 0, batch: 0, manual: 0, closing: 0 });
    return days.get(d)!;
  };
  for (const r of receipts) if (r.chemical_id === chemical_id && r.date >= mStart && r.date <= cut) ensure(r.date).receipts += Number(r.qty_kg) || 0;
  for (const [key, allocs] of fifo.allocationsByDemand) {
    const d = demandDates.get(key)?.[0];
    if (!d || d.chemical_id !== chemical_id || d.date < mStart || d.date > cut) continue;
    ensure(d.date).batch += Number(fifo.takenByDemand.get(key)) || 0;
    void allocs;
  }
  // shortage-date rows are not movement; skip
  for (const m of manualIssues) {
    if (m.chemical_id === chemical_id && m.date >= mStart && m.date <= cut) ensure(m.date).manual += Number(fifo.takenByManual.get(m.id)) || 0;
  }
  const list = [...days.values()].sort((a, b) => a.date.localeCompare(b.date));
  let bal = opening;
  for (const d of list) {
    bal = roundKg(bal + d.receipts - d.batch - d.manual);
    d.closing = bal;
  }
  return list;
}

/** Usage summary for a chemical: used on a date, used in a month, used before that month (recipe usage taken). */
export function usageSummary(
  date: string,
  month: string,
  chemicals: Pick<Chemical, "id" | "name">[],
  openingStock: OpeningStock[],
  receipts: Receipt[],
  manualIssues: ManualIssue[],
  demands: Demand[],
  asOf: string,
): { chemical_id: string; name: string; used_on_date: number; used_in_month: number; used_before_month: number }[] {
  const mStart = monthStart(month);
  const mEnd = monthEnd(month);
  const beforeCut = addDays(mStart, -1);
  const dateCut = date < asOf ? date : asOf;
  const monthCut = mEnd < asOf ? mEnd : asOf;
  const base = { chemicals, openingStock, receipts, manualIssues, demands };
  const fDate = runFifo({ ...base, asOf: dateCut });
  const fMonth = runFifo({ ...base, asOf: monthCut });
  const fBefore = runFifo({ ...base, asOf: beforeCut });
  const sum = (f: FifoResult, from: string, to: string) => {
    const m = takenBetween(f, demands, manualIssues, from, to);
    const out = new Map<string, number>();
    for (const [c, v] of m) out.set(c, v.batch);
    return out;
  };
  const onDate = sum(fDate, date, date);
  const inMonth = sum(fMonth, mStart, mEnd);
  const before = sum(fBefore, "0000-01-01", beforeCut);
  return chemicals.map((c) => ({
    chemical_id: c.id,
    name: c.name,
    used_on_date: roundKg(onDate.get(c.id) ?? 0),
    used_in_month: roundKg(inMonth.get(c.id) ?? 0),
    used_before_month: roundKg(before.get(c.id) ?? 0),
  }));
}

export { sumTaken };
