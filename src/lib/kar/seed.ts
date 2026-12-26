/** Seed masters for KAR Factory Suite. No sample lots, batches, receipts or workers are seeded. */
import type { FactorySettings, Grade, Row, StageKey, TableName } from "./types";
import { GRADES } from "./types";

const stamp = () => new Date().toISOString();

export const CHEMICALS: { name: string; note?: string }[] = [
  { name: "Common Salt" },
  { name: "Hexatan PP" },
  { name: "Soll-90" },
  { name: "Soda Ash" },
  { name: "Pelvit ISA" },
  { name: "Busan 1021" },
  { name: "Sodium Sulphide Flakes" },
  { name: "Powder Lime" },
  { name: "Erhavit-DMC" },
  { name: "Erhavit-MB" },
  { name: "Ammonium Chloride" },
  { name: "Sango Mech 1330" },
  { name: "Oropon GI" },
  { name: "Sodium Bi-Sulphite" },
  { name: "Indo Grease DG" },
  { name: "Acetic Acid" },
  { name: "Sodium Formate" },
  { name: "Sulphuric Acid" },
  { name: "Sodium Sulphite" },
  { name: "Benitan 04" },
  { name: "G.S. Powder (UCL)" },
  { name: "Benitan B04" },
  { name: "Lioderm-2 FB" },
  { name: "Busan 30L" },
  { name: "Myrobalam Powder" },
  { name: "Hypo" },
  { name: "Oxalic Acid" },
  { name: "Epsom Salt" },
  { name: "Orgtan-540" },
  { name: "Orgtan-BSI" },
  { name: "Liquid Glucose" },
  { name: "Pungam Oil" },
  { name: "Duwet-NE" },
  { name: "Benitan B05" },
  { name: "Orgtan-BLSK", note: "Used in Myrobing recipe. Not in the original ledger list – tracked so stock is not lost." },
];

export const CHEMICAL_SUPPLIERS: { code: string; name: string; chemical: string }[] = [
  { code: "SC-01", name: "Sunrise Chemicals", chemical: "Benitan B04" },
  { code: "SC-02", name: "Sunrise Chemicals", chemical: "Benitan B05" },
  { code: "SC-03", name: "Sunrise Chemicals", chemical: "Indo Grease DG" },
  { code: "SC-04", name: "Sun Chemicals", chemical: "Acetic Acid" },
  { code: "MR-05", name: "M R Saleem Ahamed & Co", chemical: "G.S. Powder (UCL)" },
  { code: "MS-06", name: "M S A Trading Company", chemical: "Myrobalam Powder" },
  { code: "SC-07", name: "Sunrise Chemicals", chemical: "Orgtan-540" },
  { code: "MC-08", name: "MAK Chemicals", chemical: "Sulphuric Acid" },
  { code: "EC-09", name: "Ellak Chemicals Industries", chemical: "Sodium Sulphide Flakes" },
  { code: "SR-10", name: "Sri Rajaganapathy Oil Traders", chemical: "Epsom Salt" },
  { code: "SR-11", name: "S R Leathers", chemical: "Powder Lime" },
  { code: "SC-12", name: "SPRM Chemicals", chemical: "Liquid Glucose" },
  { code: "GK-13", name: "Gowtham Krishna Traders", chemical: "Epsom Salt" },
  { code: "DR-14", name: "D.A. Rajashekaran & Co", chemical: "Common Salt" },
  { code: "EM-15", name: "Essar Marketing", chemical: "Soll-90" },
  { code: "EM-16", name: "Essar Marketing", chemical: "Duwet-NE" },
  { code: "GC-17", name: "G.Packiuyasamy Chemicals", chemical: "Soda Ash" },
  { code: "UC-18", name: "UCL Company Pvt Ltd South Africa", chemical: "G.S. Powder (UCL)" },
  { code: "AO-19", name: "ABC Overseas", chemical: "Sodium Formate" },
  { code: "SC-20", name: "Success Chemical Company", chemical: "Lioderm-2 FB" },
  { code: "JB-21", name: "Jai Bhartath Oil Company", chemical: "Pungam Oil" },
  { code: "GK-22", name: "Gowtham Krishna Traders", chemical: "Pungam Oil" },
  { code: "SC-23", name: "Sun Chemicals", chemical: "Hypo" },
  { code: "SC-24", name: "Sun Chemicals", chemical: "Oxalic Acid" },
  { code: "SC-25", name: "Sun Chemicals", chemical: "Common Salt" },
  { code: "SC-26", name: "Sun Chemicals", chemical: "Sodium Bi-Sulphite" },
  { code: "MS-27", name: "Mariappa Salt Traders", chemical: "Common Salt" },
  { code: "ST-28", name: "Shadhiyah Traders", chemical: "Myrobalam Powder" },
  { code: "SC-29", name: "Sun Chemicals", chemical: "Ammonium Chloride" },
];

export const HIDE_SUPPLIERS: { code: string; name: string }[] = [
  { code: "RS-09", name: "Gafoor Traders" },
  { code: "RS-07", name: "Fathima Leathers" },
  { code: "RS-14", name: "Nuzha Tanning Company" },
  { code: "RS-16", name: "Quilon Leather Mart" },
  { code: "RS-18", name: "Sadhik Hides and Skins" },
  { code: "RS-19", name: "Sathik Tanning Company" },
  { code: "RS-29", name: "S.A Traders" },
  { code: "RS-50", name: "S.S. International" },
  { code: "RS-01", name: "Aadhil Leather Exports" },
  { code: "RS-51", name: "Maaz Skin Traders" },
  { code: "RS-47", name: "Abdul Samad Mohamed Sadhik & Co" },
  { code: "RS-39", name: "White Town Leathers" },
];

export const HOLIDAYS_2026: { date: string; name: string }[] = [
  { date: "2026-01-01", name: "New Year's Day" },
  { date: "2026-01-15", name: "Pongal" },
  { date: "2026-01-16", name: "Thiruvalluvar Day" },
  { date: "2026-01-17", name: "Uzhavar Thirunal" },
  { date: "2026-01-26", name: "Republic Day" },
  { date: "2026-02-01", name: "Thai Poosam" },
  { date: "2026-03-19", name: "Telugu New Year" },
  { date: "2026-03-21", name: "Ramzan" },
  { date: "2026-03-31", name: "Mahaveer Jayanthi" },
  { date: "2026-04-03", name: "Good Friday" },
  { date: "2026-04-14", name: "Tamil New Year / Ambedkar Birthday" },
  { date: "2026-05-01", name: "May Day" },
  { date: "2026-05-28", name: "Bakrid" },
  { date: "2026-06-26", name: "Muharram" },
  { date: "2026-08-15", name: "Independence Day" },
  { date: "2026-08-26", name: "Milad-un-Nabi" },
  { date: "2026-09-04", name: "Krishna Jayanthi" },
  { date: "2026-09-14", name: "Vinayagar Chathurthi" },
  { date: "2026-10-02", name: "Gandhi Jayanthi" },
  { date: "2026-10-19", name: "Ayudha Poojai" },
  { date: "2026-10-20", name: "Vijayadasami" },
  { date: "2026-11-08", name: "Deepavali" },
  { date: "2026-12-25", name: "Christmas" },
];

type Pcts = [number | null, number | null, number | null, number | null, number | null];
type Times = Pcts;

interface SeedLine {
  stage: StageKey;
  stage_label: string;
  section: "Beamhouse" | "Tanning";
  container: "Pit" | "Paddle" | "Drum";
  chemical: string | null;
  note?: string;
  basis: "Soaking Wt" | "Flesh Wt";
  pct: Pcts | null;
  time?: Times | null;
}

const ALL = (v: number): Pcts => [v, v, v, v, v];
const ALLT = (v: number): Times => [v, v, v, v, v];
const N5 = null;

/** Recipe as supplied by the tannery. Every row is flagged "confirm recipe values". */
export const RECIPE_SEED: SeedLine[] = [
  // Soaking
  { stage: "soaking", stage_label: "Soaking", section: "Beamhouse", container: "Pit", chemical: "Common Salt", basis: "Soaking Wt", pct: null },
  { stage: "soaking", stage_label: "Soaking", section: "Beamhouse", container: "Pit", chemical: "Hexatan PP", basis: "Soaking Wt", pct: null },
  { stage: "soaking", stage_label: "Soaking", section: "Beamhouse", container: "Pit", chemical: "Soll-90", basis: "Soaking Wt", pct: ALL(0.1), time: ALLT(240) },
  { stage: "soaking", stage_label: "Soaking", section: "Beamhouse", container: "Pit", chemical: "Soda Ash", basis: "Soaking Wt", pct: ALL(0.1) },
  { stage: "soaking", stage_label: "Soaking", section: "Beamhouse", container: "Pit", chemical: "Pelvit ISA", basis: "Soaking Wt", pct: null },
  { stage: "soaking", stage_label: "Soaking", section: "Beamhouse", container: "Pit", chemical: "Busan 1021", basis: "Soaking Wt", pct: null },
  // Pasting
  { stage: "pasting", stage_label: "Pasting", section: "Beamhouse", container: "Pit", chemical: "Sodium Sulphide Flakes", basis: "Soaking Wt", pct: ALL(1.4) },
  { stage: "pasting", stage_label: "Pasting", section: "Beamhouse", container: "Pit", chemical: "Powder Lime", basis: "Soaking Wt", pct: ALL(8) },
  { stage: "pasting", stage_label: "Pasting", section: "Beamhouse", container: "Pit", chemical: "Erhavit-DMC", basis: "Soaking Wt", pct: null },
  // Liming
  { stage: "liming", stage_label: "Pit/Paddle Liming", section: "Beamhouse", container: "Pit", chemical: "Powder Lime", basis: "Soaking Wt", pct: ALL(4) },
  { stage: "liming", stage_label: "Pit/Paddle Liming", section: "Beamhouse", container: "Pit", chemical: "Sodium Sulphide Flakes", basis: "Soaking Wt", pct: null },
  { stage: "liming", stage_label: "Pit/Paddle Liming", section: "Beamhouse", container: "Pit", chemical: "Hexatan PP", basis: "Soaking Wt", pct: null },
  { stage: "liming", stage_label: "Pit/Paddle Liming", section: "Beamhouse", container: "Pit", chemical: "Erhavit-MB", basis: "Soaking Wt", pct: ALL(0.1) },
  // Re-Liming
  { stage: "reliming", stage_label: "Pit/Paddle Re-Liming", section: "Beamhouse", container: "Pit", chemical: "Powder Lime", basis: "Soaking Wt", pct: ALL(4) },
  { stage: "reliming", stage_label: "Pit/Paddle Re-Liming", section: "Beamhouse", container: "Pit", chemical: "Soda Ash", basis: "Soaking Wt", pct: ALL(0.9) },
  // De-Liming
  { stage: "deliming", stage_label: "De-Liming", section: "Beamhouse", container: "Drum", chemical: "Ammonium Chloride", basis: "Flesh Wt", pct: [1.2, 1, 0.7, 0.6, 1], time: [20, 20, 15, 15, 20] },
  { stage: "deliming", stage_label: "De-Liming", section: "Beamhouse", container: "Drum", chemical: "Sango Mech 1330", basis: "Flesh Wt", pct: [0.5, 0.2, 0.1, 0.1, 0.2], time: ALLT(10) },
  { stage: "deliming", stage_label: "De-Liming", section: "Beamhouse", container: "Drum", chemical: "Oropon GI", basis: "Flesh Wt", pct: [0.7, 0.6, 0.5, 0.4, 0.6], time: ALLT(10) },
  { stage: "deliming", stage_label: "De-Liming", section: "Beamhouse", container: "Drum", chemical: "Sodium Bi-Sulphite", basis: "Flesh Wt", pct: [0.4, 0.4, 0.2, 0.2, 0.4], time: [50, 40, 30, 30, 50] },
  // Washing
  { stage: "washing", stage_label: "Washing", section: "Beamhouse", container: "Drum", chemical: "Indo Grease DG", basis: "Flesh Wt", pct: [0.4, 0.3, 0.3, 0.2, 0.3], time: [20, 15, 15, 15, 20] },
  { stage: "washing", stage_label: "Washing", section: "Beamhouse", container: "Drum", chemical: "Duwet-NE", basis: "Flesh Wt", pct: ALL(0.15), time: ALLT(15) },
  { stage: "washing", stage_label: "Washing", section: "Beamhouse", container: "Drum", chemical: "Acetic Acid", basis: "Flesh Wt", pct: ALL(0.3), time: ALLT(15) },
  // Pickling
  { stage: "pickling", stage_label: "Pickling", section: "Beamhouse", container: "Paddle", chemical: "Common Salt", basis: "Flesh Wt", pct: ALL(18), time: ALLT(20) },
  { stage: "pickling", stage_label: "Pickling", section: "Beamhouse", container: "Paddle", chemical: "Sodium Formate", basis: "Flesh Wt", pct: ALL(0.4), time: ALLT(10) },
  { stage: "pickling", stage_label: "Pickling", section: "Beamhouse", container: "Paddle", chemical: "Sulphuric Acid", basis: "Flesh Wt", pct: ALL(1.5), time: ALLT(60) },
  // Tanning
  { stage: "tanning", stage_label: "Tanning", section: "Tanning", container: "Drum", chemical: "Water", basis: "Flesh Wt", pct: ALL(50) },
  { stage: "tanning", stage_label: "Tanning", section: "Tanning", container: "Drum", chemical: "Sodium Sulphite", basis: "Flesh Wt", pct: ALL(0.2), time: ALLT(30) },
  { stage: "tanning", stage_label: "Tanning", section: "Tanning", container: "Drum", chemical: "Benitan 04", basis: "Flesh Wt", pct: ALL(2), time: ALLT(40) },
  { stage: "tanning", stage_label: "Tanning", section: "Tanning", container: "Drum", chemical: "G.S. Powder (UCL)", note: "1st addition", basis: "Flesh Wt", pct: [10, 11, 11, 12, 10], time: ALLT(20) },
  { stage: "tanning", stage_label: "Tanning", section: "Tanning", container: "Drum", chemical: "G.S. Powder (UCL)", note: "2nd addition", basis: "Flesh Wt", pct: [10, 10, 11, 11, 9], time: ALLT(20) },
  { stage: "tanning", stage_label: "Tanning", section: "Tanning", container: "Drum", chemical: "Sodium Bi-Sulphite", basis: "Flesh Wt", pct: ALL(0.5), time: ALLT(40) },
  { stage: "tanning", stage_label: "Tanning", section: "Tanning", container: "Drum", chemical: "Benitan B04", basis: "Flesh Wt", pct: ALL(1), time: ALLT(40) },
  { stage: "tanning", stage_label: "Tanning", section: "Tanning", container: "Drum", chemical: "Lioderm-2 FB", basis: "Flesh Wt", pct: [0.5, 0.4, 0.3, 0.2, 0.6], time: ALLT(60) },
  { stage: "tanning", stage_label: "Tanning", section: "Tanning", container: "Drum", chemical: "Busan 30L", basis: "Flesh Wt", pct: null },
  // Myrobing
  { stage: "myrobing", stage_label: "Myrobing", section: "Tanning", container: "Drum", chemical: "Water", basis: "Flesh Wt", pct: ALL(35) },
  { stage: "myrobing", stage_label: "Myrobing", section: "Tanning", container: "Drum", chemical: "Myrobalam Powder", basis: "Flesh Wt", pct: ALL(5) },
  { stage: "myrobing", stage_label: "Myrobing", section: "Tanning", container: "Drum", chemical: "Sodium Sulphite", basis: "Flesh Wt", pct: ALL(0.07) },
  { stage: "myrobing", stage_label: "Myrobing", section: "Tanning", container: "Drum", chemical: "Hypo", basis: "Flesh Wt", pct: ALL(0.07) },
  { stage: "myrobing", stage_label: "Myrobing", section: "Tanning", container: "Drum", chemical: "Oxalic Acid", basis: "Flesh Wt", pct: ALL(0.03) },
  { stage: "myrobing", stage_label: "Myrobing", section: "Tanning", container: "Drum", chemical: "Orgtan-BLSK", basis: "Flesh Wt", pct: ALL(1) },
  // Re-Tanning (G.S. Powder)
  { stage: "retanning", stage_label: "Re-Tanning (G.S. Powder)", section: "Tanning", container: "Drum", chemical: "Epsom Salt", basis: "Flesh Wt", pct: ALL(2) },
  { stage: "retanning", stage_label: "Re-Tanning (G.S. Powder)", section: "Tanning", container: "Drum", chemical: "Orgtan-540", basis: "Flesh Wt", pct: ALL(0.5) },
  { stage: "retanning", stage_label: "Re-Tanning (G.S. Powder)", section: "Tanning", container: "Drum", chemical: "Orgtan-BSI", basis: "Flesh Wt", pct: ALL(0.03), time: ALLT(60) },
  // Oiling
  { stage: "oiling", stage_label: "Oiling", section: "Tanning", container: "Drum", chemical: "Water", basis: "Flesh Wt", pct: ALL(35) },
  { stage: "oiling", stage_label: "Oiling", section: "Tanning", container: "Drum", chemical: "Liquid Glucose", basis: "Flesh Wt", pct: [5.5, 5.5, 6, 6, 5.5] },
  { stage: "oiling", stage_label: "Oiling", section: "Tanning", container: "Drum", chemical: "Epsom Salt", basis: "Flesh Wt", pct: ALL(5) },
  { stage: "oiling", stage_label: "Oiling", section: "Tanning", container: "Drum", chemical: "Hypo", basis: "Flesh Wt", pct: ALL(0.07) },
  { stage: "oiling", stage_label: "Oiling", section: "Tanning", container: "Drum", chemical: "Oxalic Acid", basis: "Flesh Wt", pct: ALL(0.03), time: ALLT(30) },
  { stage: "oiling", stage_label: "Oiling", section: "Tanning", container: "Drum", chemical: "Orgtan-BSI", basis: "Flesh Wt", pct: ALL(0.03) },
  { stage: "oiling", stage_label: "Oiling", section: "Tanning", container: "Drum", chemical: "Pungam Oil", basis: "Flesh Wt", pct: [1.1, 1, 0.9, 0.8, 1.2], time: ALLT(20) },
];

export const SHIFTS_SEED = [
  { id: "shift-staff-general", name: "Staff General", commence: "09:00", rest: "13:00", end: "17:00", hours: 8, sort_order: 1 },
  { id: "shift-labour-day", name: "Labour Day", commence: "07:00", rest: "13:00", end: "16:00", hours: 8, sort_order: 2 },
  { id: "shift-1", name: "Shift 1", commence: "07:00", rest: "13:00", end: "16:00", hours: 8, sort_order: 3 },
  { id: "shift-2", name: "Shift 2", commence: "09:00", rest: "14:00", end: "18:00", hours: 8, sort_order: 4 },
  { id: "shift-3", name: "Shift 3", commence: "22:00", rest: "02:00", end: "06:00", hours: 8, sort_order: 5 },
];

export function defaultFactorySettings(): Omit<FactorySettings, "id" | "org_id"> {
  return {
    factory_name: "K.A.R. LEATHERS PVT.LTD",
    address: "Dindigul, Tamil Nadu",
    registration_no: "",
    occupier: "",
    manager: "",
    weekly_off_day: 0,
    week_start_day: 6,
    weekly_off_rule: "Conditional",
    holiday_rule: "Conditional",
    min_days_for_weekly_off: 6,
    leave_counts_for_weekly_off: true,
    holiday_check_nearest_working: true,
    apply_rules_to_monthly: false,
    blank_is_absent: true,
    pf_rate: 0.12,
    pf_ceiling: 99999,
    esi_rate: 0.0075,
    esi_limit: 21000,
    lwf: 0,
    days_divisor: 0,
    default_shift_monthly: "Staff General",
    default_shift_daily: "Labour Day",
    carry_forward_rate: true,
  };
}

const NATIONAL_SEED: Record<string, { date: string; name: string }[]> = {
  "2026-01": [{ date: "2026-01-26", name: "Republic Day" }],
  "2026-08": [{ date: "2026-08-15", name: "Independence Day" }],
  "2026-10": [{ date: "2026-10-02", name: "Gandhi Jayanti" }],
};

/** National holidays + month settings row seeded for a month (26-01, 15-08, 02-10). */
export function seedMonth(month: string): { month_settings: Row[]; national_holidays: Row[]; festival_holidays: Row[] } {
  const t = stamp();
  return {
    month_settings: [{ id: month, month, created_at: t, updated_at: t }],
    national_holidays: (NATIONAL_SEED[month] ?? []).map((h) => ({
      id: `${month}|${h.date}`,
      month,
      date: h.date,
      name: h.name,
      created_at: t,
      updated_at: t,
    })),
    festival_holidays: [],
  };
}

/** Complete masters seed. Deterministic ids make seeding idempotent across devices. */
export function buildSeed(): Partial<Record<TableName, Row[]>> {
  const t = stamp();
  const base = { created_at: t, updated_at: t };

  const chemicals: Row[] = CHEMICALS.map((c, i) => ({
    id: c.name,
    name: c.name,
    min_level: 0,
    sort_order: i + 1,
    note: c.note ?? null,
    ...base,
  }));

  const suppliers: Row[] = CHEMICAL_SUPPLIERS.map((s) => ({
    id: s.code,
    code: s.code,
    name: s.name,
    chemical_id: s.chemical,
    ...base,
  }));

  // Supplier map: up to 3 usual suppliers per chemical, in seed order
  const supplier_map: Row[] = [];
  const usualByChem = new Map<string, string>();
  for (const c of CHEMICALS) {
    const list = CHEMICAL_SUPPLIERS.filter((s) => s.chemical === c.name);
    list.slice(0, 3).forEach((s, i) => {
      supplier_map.push({ id: `${c.name}|${s.code}`, chemical_id: c.name, supplier_code: s.code, priority: i + 1, ...base });
      if (!usualByChem.has(c.name)) usualByChem.set(c.name, s.code);
    });
  }

  const hide_suppliers: Row[] = HIDE_SUPPLIERS.map((h) => ({ id: h.code, code: h.code, name: h.name, ...base }));

  const ph_master: Row[] = GRADES.map((g: Grade) => ({ id: g, grade: g, ph: null, ...base }));

  const holidays: Row[] = HOLIDAYS_2026.map((h) => ({ id: h.date, date: h.date, name: h.name, skip: true, year: 2026, ...base }));

  const recipe_lines: Row[] = RECIPE_SEED.map((l, i) => {
    const chem = l.chemical;
    const supplierCode = chem ? usualByChem.get(chem) ?? null : null;
    return {
      id: `${l.stage}|${String(i + 1).padStart(3, "0")}`,
      section: l.section,
      stage: l.stage,
      stage_label: l.stage_label,
      container: l.container,
      line_note: l.note ?? null,
      chemical_id: chem,
      pct_basis: l.basis,
      pct_i: l.pct ? l.pct[0] : null,
      pct_ii: l.pct ? l.pct[1] : null,
      pct_iii: l.pct ? l.pct[2] : null,
      pct_iv: l.pct ? l.pct[3] : null,
      pct_heavy: l.pct ? l.pct[4] : null,
      time_i: l.time ? l.time[0] : null,
      time_ii: l.time ? l.time[1] : null,
      time_iii: l.time ? l.time[2] : null,
      time_iv: l.time ? l.time[3] : null,
      time_heavy: l.time ? l.time[4] : null,
      usual_supplier_code: supplierCode,
      sort_order: i + 1,
      needs_confirm: true,
      ...base,
    };
  });

  return {
    settings: [{ id: "app", batch_prefix: "A", batch_start: 513, ...base }],
    chemicals,
    suppliers,
    supplier_map,
    hide_suppliers,
    ph_master,
    holidays,
    recipe_lines,
    shifts: SHIFTS_SEED.map((s) => ({ ...s, ...base })),
    factory_settings: [{ id: "main", ...defaultFactorySettings(), ...base }],
  };
}

/** Tables that hold day-to-day records (cleared by "Clear sample data"). Masters are kept. */
export const TRANSACTION_TABLES: TableName[] = [
  "lots",
  "soakings",
  "batches",
  "batch_lots",
  "receipts",
  "manual_issues",
  "opening_stock",
  "attendance_entries",
  "wage_week_rates",
  "form15_entries",
  "form25_remarks",
];

export { N5 };
