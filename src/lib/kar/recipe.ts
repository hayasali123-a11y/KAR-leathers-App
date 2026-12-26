/** Soaking part letters, batch calculations, recipe quantities, process sheets and stock demands. */
import { roundKg } from "./codes";
import { computeAutoDates, type HolidayLike } from "./dates";
import {
  GRADES,
  STAGES,
  SHEET1_STAGES,
  SHEET2_STAGES,
  stageMeta,
  type Batch,
  type BatchLot,
  type Chemical,
  type Grade,
  type Lot,
  type PhMaster,
  type RecipeLine,
  type Soaking,
  type StageKey,
} from "./types";

export const LB_PER_KG = 2.2046;

export interface PickKeyInfo {
  key: string;
  lot_id: string;
  lot_no: string;
  soak_date: string;
  grade: Grade;
  part: string;
  pieces: number;
  soaking_wt_kg: number;
  avg: number; // kg per piece
  avg_lb_pc: number;
}

/** Distinct soaking dates of every lot in ascending order (A, B, C …). */
export function lotSoakDates(soakings: Pick<Soaking, "lot_id" | "date">[]): Map<string, string[]> {
  const map = new Map<string, Set<string>>();
  for (const s of soakings) {
    if (!s.lot_id || !s.date) continue;
    if (!map.has(s.lot_id)) map.set(s.lot_id, new Set());
    map.get(s.lot_id)!.add(s.date);
  }
  const out = new Map<string, string[]>();
  for (const [lotId, set] of map) out.set(lotId, [...set].sort());
  return out;
}

/** Part letter for a lot + soaking date: A for the first date, B for the next, etc. */
export function partFor(lotId: string, date: string, datesByLot: Map<string, string[]>): string {
  const dates = datesByLot.get(lotId) ?? [];
  const i = dates.indexOf(date);
  if (i < 0) return "";
  // A..Z, then AA..
  let n = i;
  let out = "";
  do {
    out = String.fromCharCode(65 + (n % 26)) + out;
    n = Math.floor(n / 26) - 1;
  } while (n >= 0);
  return out;
}

/** Pick keys: one per lot + soaking date + grade, e.g. "L61 A III". */
export function buildPickKeys(soakings: Soaking[]): PickKeyInfo[] {
  const datesByLot = lotSoakDates(soakings);
  const map = new Map<string, PickKeyInfo>();
  for (const s of soakings) {
    if (!(Number(s.pieces) > 0)) continue;
    const part = partFor(s.lot_id, s.date, datesByLot);
    const key = `${s.lot_no} ${part} ${s.grade}`;
    const hit = map.get(key);
    if (hit) {
      hit.pieces += Number(s.pieces) || 0;
      hit.soaking_wt_kg += Number(s.soaking_wt_kg) || 0;
    } else {
      map.set(key, {
        key,
        lot_id: s.lot_id,
        lot_no: s.lot_no,
        soak_date: s.date,
        grade: s.grade,
        part,
        pieces: Number(s.pieces) || 0,
        soaking_wt_kg: Number(s.soaking_wt_kg) || 0,
        avg: 0,
        avg_lb_pc: 0,
      });
    }
  }
  for (const k of map.values()) {
    k.avg = k.pieces > 0 ? k.soaking_wt_kg / k.pieces : 0;
    k.avg_lb_pc = k.pieces > 0 ? (k.soaking_wt_kg * LB_PER_KG) / k.pieces : 0;
  }
  return [...map.values()].sort((a, b) => a.soak_date.localeCompare(b.soak_date) || a.lot_no.localeCompare(b.lot_no) || GRADES.indexOf(a.grade) - GRADES.indexOf(b.grade));
}

/** Soaking Log rows with auto part, avg lb/pc and pick key. */
export function soakingMeta(soakings: Soaking[]) {
  const datesByLot = lotSoakDates(soakings);
  const keys = new Map(buildPickKeys(soakings).map((k) => [k.key, k]));
  return soakings.map((s) => {
    const part = partFor(s.lot_id, s.date, datesByLot);
    const pick_key = `${s.lot_no} ${part} ${s.grade}`;
    const pieces = Number(s.pieces) || 0;
    const avg_lb_pc = pieces > 0 ? ((Number(s.soaking_wt_kg) || 0) * LB_PER_KG) / pieces : 0;
    return { ...s, part, pick_key, avg_lb_pc, keyInfo: keys.get(pick_key) };
  });
}

/** Lot register auto columns. */
export function lotSummary(lot: Lot, soakings: Soaking[]) {
  const mine = soakings.filter((s) => s.lot_id === lot.id);
  const soaked = mine.reduce((a, s) => a + (Number(s.pieces) || 0), 0);
  const dates = new Set(mine.map((s) => s.date).filter(Boolean));
  return {
    soaked_to_date: soaked,
    balance_pieces: (Number(lot.total_pieces) || 0) - soaked,
    soakings_so_far: dates.size,
  };
}

export interface BatchLotCalc {
  bl: BatchLot;
  info?: PickKeyInfo;
  avg_per_pc: number;
  soaking_wt: number;
  flesh_wt: number;
  flesh_pct: number;
}

export interface BatchCalc {
  batch: Batch;
  lots: BatchLotCalc[];
  total_pieces: number;
  soaking_wt: number;
  flesh_wt: number;
  flesh_pct: number;
  grades: Grade[];
  gradesLabel: string;
  dates: ReturnType<typeof computeAutoDates>;
  nth_of_date: number;
}

export function calcBatch(
  batch: Batch,
  allBatchLots: BatchLot[],
  keyIndex: Map<string, PickKeyInfo>,
): BatchCalc {
  const mine = allBatchLots.filter((l) => l.batch_id === batch.id).sort((a, b) => (a.position ?? 0) - (b.position ?? 0));
  const raw = mine.map((bl) => {
    const info = keyIndex.get(bl.lot_key);
    const avg = info?.avg ?? 0;
    const soaking = (Number(bl.pieces) || 0) * avg;
    return { bl, info, avg_per_pc: avg, soaking_wt: soaking, flesh_wt: 0, flesh_pct: 0 };
  });
  const total_pieces = raw.reduce((a, l) => a + (Number(l.bl.pieces) || 0), 0);
  const soaking_wt = raw.reduce((a, l) => a + l.soaking_wt, 0);
  const flesh_wt = Number(batch.flesh_wt_kg) || 0;
  const lots = raw.map((l) => {
    const share = soaking_wt > 0 ? l.soaking_wt / soaking_wt : 0;
    const fw = flesh_wt * share;
    return { ...l, flesh_wt: fw, flesh_pct: l.soaking_wt > 0 ? (fw / l.soaking_wt) * 100 : 0 };
  });
  const grades = GRADES.filter((g) => mine.some((l) => l.grade === g));
  return {
    batch,
    lots,
    total_pieces,
    soaking_wt,
    flesh_wt,
    flesh_pct: soaking_wt > 0 ? (flesh_wt / soaking_wt) * 100 : 0,
    grades,
    gradesLabel: grades.join(", "),
    dates: computeAutoDates(batch.date, [], batch),
    nth_of_date: 0,
  };
}

/** Add auto dates using the holiday list and the "nth of date" rank. */
export function calcBatches(batches: Batch[], batchLots: BatchLot[], soakings: Soaking[], holidays: HolidayLike[]): BatchCalc[] {
  const keys = new Map(buildPickKeys(soakings).map((k) => [k.key, k]));
  const sorted = [...batches].sort((a, b) => (a.batch_seq ?? 0) - (b.batch_seq ?? 0));
  const byDate = new Map<string, number>();
  return sorted.map((b) => {
    const c = calcBatch(b, batchLots, keys);
    const n = (byDate.get(b.date) ?? 0) + 1;
    byDate.set(b.date, n);
    return { ...c, nth_of_date: n, dates: computeAutoDates(b.date, holidays, b) };
  });
}

/**
 * Batches whose part is separated in the batch log:
 *  - the same lot-key (lot + part + grade) is split across more than one batch, or
 *  - one batch mixes two part letters (A, B …) of the same lot.
 * Part 2 Log hides these rows by default and shows only the batches that are not separated.
 */
export function separatedBatchIds(calcs: BatchCalc[], allBatchLots: BatchLot[]): Set<string> {
  const keyOf = (bl: BatchLot) => bl.lot_key || `${bl.lot_no} ${bl.part} ${bl.grade}`;
  const batchesByKey = new Map<string, Set<string>>();
  for (const bl of allBatchLots) {
    const k = keyOf(bl);
    if (!batchesByKey.has(k)) batchesByKey.set(k, new Set());
    batchesByKey.get(k)!.add(bl.batch_id);
  }
  const out = new Set<string>();
  for (const c of calcs) {
    const partsByLot = new Map<string, Set<string>>();
    for (const l of c.lots) {
      const lot = l.bl.lot_no || keyOf(l.bl);
      if (!partsByLot.has(lot)) partsByLot.set(lot, new Set());
      partsByLot.get(lot)!.add(l.bl.part || "");
    }
    const splitKey = c.lots.some((l) => (batchesByKey.get(keyOf(l.bl))?.size ?? 0) > 1);
    const mixedParts = [...partsByLot.values()].some((s) => s.size > 1);
    if (splitKey || mixedParts) out.add(c.batch.id);
  }
  return out;
}

/** Batch entry validation for one batch's lot rows against soaked balances. */
export function validateBatchLots(
  lines: { lot_key: string; pieces: number }[],
  keyIndex: Map<string, PickKeyInfo>,
  allBatchLots: BatchLot[],
  editingBatchId: string | null,
): { ok: boolean; errors: string[]; warnings: string[] } {
  const errors: string[] = [];
  const warnings: string[] = [];
  const nonEmpty = lines.filter((l) => l.lot_key || Number(l.pieces) > 0);
  if (nonEmpty.length === 0) errors.push("Add at least one lot-key with pieces.");
  if (nonEmpty.length > 3) errors.push("A batch can hold at most 3 lot-keys.");
  if (nonEmpty.some((l) => !keyIndex.has(l.lot_key))) errors.push("Pick a valid lot-key for every line.");
  const usedByKey = new Map<string, number>();
  for (const bl of allBatchLots) {
    if (editingBatchId && bl.batch_id === editingBatchId) continue;
    usedByKey.set(bl.lot_key, (usedByKey.get(bl.lot_key) ?? 0) + (Number(bl.pieces) || 0));
  }
  for (const l of nonEmpty) {
    const pieces = Number(l.pieces) || 0;
    if (!(pieces > 0)) {
      errors.push(`${l.lot_key || "Lot line"}: pieces must be more than 0.`);
      continue;
    }
    const info = keyIndex.get(l.lot_key);
    if (!info) continue;
    const already = usedByKey.get(l.lot_key) ?? 0;
    if (already + pieces > info.pieces) {
      errors.push(`${l.lot_key}: ${already + pieces} pieces exceeds the soaked quantity (${info.pieces}; balance before this batch ${Math.max(0, info.pieces - already)}).`);
    }
  }
  return { ok: errors.length === 0, errors, warnings };
}

/* ----------------------------- recipe helpers ----------------------------- */

const gradeSuffix: Record<Grade, "i" | "ii" | "iii" | "iv" | "heavy"> = {
  I: "i",
  II: "ii",
  III: "iii",
  IV: "iv",
  Heavy: "heavy",
};

export function linePct(line: RecipeLine, grade: Grade): number {
  const v = (line as any)[`pct_${gradeSuffix[grade]}`];
  return v == null || v === "" ? 0 : Number(v) || 0;
}

export function lineTime(line: RecipeLine, grade: Grade): number | null {
  const v = (line as any)[`time_${gradeSuffix[grade]}`];
  return v == null || v === "" ? null : Number(v);
}

const uniq = (xs: (number | string | null | undefined)[]) => [...new Set(xs.filter((x) => x !== null && x !== undefined && x !== ""))];

/** "0.7/0.6" for mixed grades, "0.1" when all grades share one value. */
export function pctLabel(line: RecipeLine, grades: Grade[]): string {
  const vals = uniq(grades.map((g) => linePct(line, g)));
  return vals.join("/");
}

export function timeLabel(line: RecipeLine, grades: Grade[]): string {
  const vals = uniq(grades.map((g) => lineTime(line, g)));
  return vals.join("/");
}

export function phLabel(grades: Grade[], phMaster: PhMaster[]): string {
  const vals = uniq(grades.map((g) => phMaster.find((p) => p.grade === g)?.ph ?? null));
  return vals.join(" / ");
}

/** Recipe quantity for one batch, stage and line, rounded to 0.01 kg (2 decimals, half up). Mixed grades lot by lot. */
export function recipeQty(calc: BatchCalc, line: RecipeLine): number {
  let sum = 0;
  for (const l of calc.lots) {
    const g = l.bl.grade as Grade;
    const pct = linePct(line, g);
    if (!pct) continue;
    sum += l.soaking_wt * (pct / 100);
  }
  return roundKg(sum);
}

export function recipeQtyBasis(calc: BatchCalc, line: RecipeLine): number {
  let sum = 0;
  for (const l of calc.lots) {
    const g = l.bl.grade as Grade;
    const pct = linePct(line, g);
    if (!pct) continue;
    const basis = line.pct_basis === "Soaking Wt" ? l.soaking_wt : l.flesh_wt;
    sum += basis * (pct / 100);
  }
  return roundKg(sum);
}

/* ------------------------------ stock demands ------------------------------ */

export interface Demand {
  /** stable key: batch|stage|line */
  key: string;
  date: string;
  batch_id: string;
  batch_no: string;
  batch_seq: number;
  stage: StageKey;
  stage_label: string;
  stage_index: number;
  line_index: number;
  chemical_id: string;
  qty: number;
}

/**
 * Every tracked chemical need of every batch on its operation date (rounded to 0.01 kg).
 * Water and chemicals that are not in the ledger are skipped. The FIFO engine then
 * applies the stock limit against the as-of date.
 */
export function buildDemands(
  batches: Batch[],
  batchLots: BatchLot[],
  soakings: Soaking[],
  recipeLines: RecipeLine[],
  chemicals: Pick<Chemical, "id" | "name">[],
  holidays: HolidayLike[],
): Demand[] {
  const tracked = new Set(chemicals.map((c) => c.id));
  const calcs = calcBatches(batches, batchLots, soakings, holidays);
  const lines = [...recipeLines].sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0));
  const out: Demand[] = [];
  for (const c of calcs) {
    for (let si = 0; si < STAGES.length; si++) {
      const st = STAGES[si];
      const date = (c.dates as unknown as Record<string, string>)[`${st.key}_date`];
      if (!date) continue;
      const stageLines = lines.filter((l) => l.stage === st.key);
      for (let li = 0; li < stageLines.length; li++) {
        const line = stageLines[li];
        if (!line.chemical_id || !tracked.has(line.chemical_id)) continue;
        const qty = recipeQtyBasis(c, line);
        if (!(qty > 0)) continue;
        out.push({
          key: `${c.batch.id}|${st.key}|${li}`,
          date,
          batch_id: c.batch.id,
          batch_no: c.batch.batch_no,
          batch_seq: c.batch.batch_seq ?? 0,
          stage: st.key,
          stage_label: st.label,
          stage_index: si,
          line_index: li,
          chemical_id: line.chemical_id,
          qty,
        });
      }
    }
  }
  return out.sort(
    (a, b) =>
      a.date.localeCompare(b.date) ||
      a.batch_seq - b.batch_seq ||
      a.stage_index - b.stage_index ||
      a.line_index - b.line_index,
  );
}

/* ------------------------------ process sheets ------------------------------ */

export interface SheetRow {
  line: RecipeLine;
  pct_label: string;
  time_label: string;
  qty: number;
  tracked: boolean;
  usual_supplier_code: string;
  ph: string;
}

export interface SheetStage {
  stage: StageKey;
  label: string;
  container: string;
  date: string;
  drum: string;
  ph: string;
  rows: SheetRow[];
  total_chemical: number;
}

export interface ProcessSheetData {
  calc: BatchCalc;
  lotRows: {
    label: string;
    lot_no: string;
    hide_supplier: string;
    grade: string;
    pieces: number;
    soaking_wt: number;
    avg_lb_pc: number;
    flesh_wt: number;
    flesh_pct: number;
  }[];
  gradeMix: { grade: Grade; pieces: number; soaking_wt: number; flesh_wt: number; avg_lb_pc: number; flesh_pct: number; lots: string[] }[];
  sheet1: SheetStage[];
  sheet2: SheetStage[];
}

export function buildProcessSheet(
  calc: BatchCalc,
  recipeLines: RecipeLine[],
  chemicals: Pick<Chemical, "id" | "name">[],
  phMaster: PhMaster[],
  lots: Pick<Lot, "id" | "hide_supplier_name">[],
): ProcessSheetData {
  const tracked = new Set(chemicals.map((c) => c.id));
  const lines = [...recipeLines].sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0));
  const drums: Record<string, string> = {
    tanning: calc.batch.tanning_drum ?? "",
    myrobing: calc.batch.myrobing_drum ?? "",
    oiling: calc.batch.oiling_drum ?? "",
  };
  const makeStage = (stage: StageKey): SheetStage => {
    const st = stageMeta(stage);
    const date = (calc.dates as unknown as Record<string, string>)[`${stage}_date`] ?? "";
    const rows: SheetRow[] = lines
      .filter((l) => l.stage === stage)
      .map((line) => ({
        line,
        pct_label: pctLabel(line, calc.grades),
        time_label: timeLabel(line, calc.grades),
        qty: recipeQtyBasis(calc, line),
        tracked: !!line.chemical_id && tracked.has(line.chemical_id) && line.chemical_id !== "Water",
        usual_supplier_code: line.usual_supplier_code ?? "",
        ph: phLabel(calc.grades, phMaster),
      }));
    const container = rows[0]?.line.container || st.section;
    return {
      stage,
      label: st.label,
      container,
      date,
      drum: drums[stage] ?? "",
      ph: phLabel(calc.grades, phMaster),
      rows,
      total_chemical: roundKg(rows.filter((r) => r.tracked).reduce((a, r) => a + r.qty, 0)),
    };
  };
  const lotRows = calc.lots.map((l, i) => {
    const fullLot = lots.find((x) => x.id === l.bl.lot_id);
    const pieces = Number(l.bl.pieces) || 0;
    return {
      label: `Soaking ${i + 1}`,
      lot_no: l.bl.lot_no,
      hide_supplier: fullLot?.hide_supplier_name ?? "",
      grade: l.bl.grade,
      pieces,
      soaking_wt: l.soaking_wt,
      avg_lb_pc: pieces > 0 ? (l.soaking_wt * LB_PER_KG) / pieces : 0,
      flesh_wt: l.flesh_wt,
      flesh_pct: l.flesh_pct,
    };
  });
  const gradeMix = calc.grades.map((g) => {
    const ls = calc.lots.filter((l) => l.bl.grade === g);
    const pieces = ls.reduce((a, l) => a + (Number(l.bl.pieces) || 0), 0);
    const sw = ls.reduce((a, l) => a + l.soaking_wt, 0);
    const fw = ls.reduce((a, l) => a + l.flesh_wt, 0);
    return {
      grade: g,
      pieces,
      soaking_wt: sw,
      flesh_wt: fw,
      avg_lb_pc: pieces > 0 ? (sw * LB_PER_KG) / pieces : 0,
      flesh_pct: sw > 0 ? (fw / sw) * 100 : 0,
      lots: ls.map((l) => l.bl.lot_key),
    };
  });
  return {
    calc,
    lotRows,
    gradeMix,
    sheet1: SHEET1_STAGES.map(makeStage),
    sheet2: SHEET2_STAGES.map(makeStage),
  };
}
