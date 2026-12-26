/**
 * Sep–Dec 2026 chemical receipts and Sep 2026 opening stock, taken from the
 * stock receipts and stock ledger sheets (Sep to Dec 2026).
 *
 * The stock ledger itself is calculated by the app from these rows, the batch
 * chemical demands and the selected rounding. Importing is idempotent:
 * receipts are matched to an existing row with the same date, chemical and
 * quantity (so the existing id and rate are kept), otherwise a stable id is used.
 */
import type { Receipt, Row } from "./types";
import { parseAnyDate, swapDayMonth } from "./receiptDates";

export const LEDGER_2026_IMPORT_KEY = "kar.ledger2026.v2";
/** One-time repair of receipt dates stored as DD-MM-YYYY / MM-DD-YYYY or with day and month swapped. */
export const RECEIPT_DATE_FIX_KEY = "kar.receiptDates.v1";
/** Opening stock is dated the day before September so Sep opening = the sheet's opening balance. */
export const LEDGER_2026_OPENING_DATE = "2026-08-31";

/** Opening balance (kg) on 01-09-2026, from the September stock ledger sheet. */
export const OPENING_SEP_2026: { chemical: string; qty: number }[] = [
  { chemical: "Common Salt", qty: 14040 },
  { chemical: "Hexatan PP", qty: 0 },
  { chemical: "Soll-90", qty: 103 },
  { chemical: "Soda Ash", qty: 695 },
  { chemical: "Pelvit ISA", qty: 0 },
  { chemical: "Busan 1021", qty: 0 },
  { chemical: "Sodium Sulphide Flakes", qty: 2889 },
  { chemical: "Powder Lime", qty: 14941 },
  { chemical: "Erhavit-DMC", qty: 0 },
  { chemical: "Erhavit-MB", qty: 2386 },
  { chemical: "Ammonium Chloride", qty: 2076 },
  { chemical: "Sango Mech 1330", qty: 0 },
  { chemical: "Oropon GI", qty: 1265 },
  { chemical: "Sodium Bi-Sulphite", qty: 1589 },
  { chemical: "Indo Grease DG", qty: 0 },
  { chemical: "Acetic Acid", qty: 208 },
  { chemical: "Sodium Formate", qty: 345 },
  { chemical: "Sulphuric Acid", qty: 227 },
  { chemical: "Sodium Sulphite", qty: 216 },
  { chemical: "Benitan B05", qty: 960 },
  { chemical: "G.S. Powder (UCL)", qty: 66695 },
  { chemical: "Benitan B04", qty: 3950 },
  { chemical: "Lioderm-2 FB", qty: 404 },
  { chemical: "Busan 30L", qty: 0 },
  { chemical: "Myrobalam Powder", qty: 1005 },
  { chemical: "Hypo", qty: 232 },
  { chemical: "Oxalic Acid", qty: 248 },
  { chemical: "Epsom Salt", qty: 1600 },
  { chemical: "Orgtan-540", qty: 39 },
  { chemical: "Orgtan-BSI", qty: 117 },
  { chemical: "Liquid Glucose", qty: 3600 },
  { chemical: "Pungam Oil", qty: 1031 },
  { chemical: "Duwet-NE", qty: 40 },
];

export type SheetReceipt = {
  date: string;
  chemical: string;
  bill_no: string;
  supplier_code: string;
  supplier_name: string;
  qty_kg: number;
  chemical_batch_no: string;
};

/** 79 receipts dated 01-09-2026 to 11-12-2026, from the stock receipts sheet. */
export const RECEIPTS_2026: SheetReceipt[] = [
  { date: "2026-09-01", chemical: "Benitan B05", bill_no: "326", supplier_code: "SC-02", supplier_name: "Sunrise Chemicals", qty_kg: 2000, chemical_batch_no: "3132/33106.26" },
  { date: "2026-09-01", chemical: "Indo Grease DG", bill_no: "326", supplier_code: "SC-03", supplier_name: "Sunrise Chemicals", qty_kg: 500, chemical_batch_no: "ELEB336" },
  { date: "2026-09-01", chemical: "Benitan B04", bill_no: "326", supplier_code: "SC-01", supplier_name: "Sunrise Chemicals", qty_kg: 2000, chemical_batch_no: "1/4/516/07-26" },
  { date: "2026-09-03", chemical: "Acetic Acid", bill_no: "302", supplier_code: "SC-04", supplier_name: "Sun Chemicals", qty_kg: 360, chemical_batch_no: "" },
  { date: "2026-09-03", chemical: "G.S. Powder (UCL)", bill_no: "33", supplier_code: "MR-05", supplier_name: "M R Saleem Ahamed & Co", qty_kg: 5000, chemical_batch_no: "" },
  { date: "2026-09-05", chemical: "Orgtan-540", bill_no: "339", supplier_code: "SC-07", supplier_name: "Sunrise Chemicals", qty_kg: 300, chemical_batch_no: "ELEG8389 ELEEE 8247" },
  { date: "2026-09-07", chemical: "Myrobalam Powder", bill_no: "164", supplier_code: "MS-06", supplier_name: "M S A Trading Company", qty_kg: 3000, chemical_batch_no: "" },
  { date: "2026-09-07", chemical: "Sulphuric Acid", bill_no: "93", supplier_code: "MC-08", supplier_name: "MAK Chemicals", qty_kg: 1500, chemical_batch_no: "" },
  { date: "2026-09-07", chemical: "Sodium Sulphide Flakes", bill_no: "247", supplier_code: "EC-09", supplier_name: "Ellak Chemicals Industries", qty_kg: 1000, chemical_batch_no: "" },
  { date: "2026-09-07", chemical: "Epsom Salt", bill_no: "220", supplier_code: "SR-10", supplier_name: "Sri Rajaganapathy Oil Traders", qty_kg: 1000, chemical_batch_no: "" },
  { date: "2026-09-09", chemical: "Epsom Salt", bill_no: "226", supplier_code: "SR-10", supplier_name: "Sri Rajaganapathy Oil Traders", qty_kg: 1000, chemical_batch_no: "" },
  { date: "2026-09-11", chemical: "Epsom Salt", bill_no: "230", supplier_code: "SR-10", supplier_name: "Sri Rajaganapathy Oil Traders", qty_kg: 5000, chemical_batch_no: "" },
  { date: "2026-09-11", chemical: "Powder Lime", bill_no: "260", supplier_code: "SR-11", supplier_name: "S R Leathers", qty_kg: 9950, chemical_batch_no: "" },
  { date: "2026-09-12", chemical: "Liquid Glucose", bill_no: "3680", supplier_code: "SC-12", supplier_name: "SPRM Chemicals", qty_kg: 7500, chemical_batch_no: "" },
  { date: "2026-09-17", chemical: "Epsom Salt", bill_no: "260", supplier_code: "GK-13", supplier_name: "Gowtham Krishna Traders", qty_kg: 5000, chemical_batch_no: "" },
  { date: "2026-09-17", chemical: "Common Salt", bill_no: "137", supplier_code: "DR-14", supplier_name: "D.A. Rajashekaran & Co", qty_kg: 21770, chemical_batch_no: "" },
  { date: "2026-09-28", chemical: "Soll-90", bill_no: "556", supplier_code: "EM-15", supplier_name: "Essar Marketing", qty_kg: 250, chemical_batch_no: "B/2511070728" },
  { date: "2026-09-28", chemical: "Duwet-NE", bill_no: "556", supplier_code: "EM-16", supplier_name: "Essar Marketing", qty_kg: 250, chemical_batch_no: "B/2622060724" },
  { date: "2026-10-06", chemical: "Sodium Sulphide Flakes", bill_no: "302", supplier_code: "EC-09", supplier_name: "Ellak Chemicals Industries", qty_kg: 1000, chemical_batch_no: "" },
  { date: "2026-10-06", chemical: "Soda Ash", bill_no: "740", supplier_code: "GC-17", supplier_name: "G.Packiuyasamy Chemicals", qty_kg: 1000, chemical_batch_no: "" },
  { date: "2026-10-07", chemical: "Orgtan-540", bill_no: "398", supplier_code: "SC-07", supplier_name: "Sunrise Chemicals", qty_kg: 300, chemical_batch_no: "ELEE8247 ELEG8389" },
  { date: "2026-10-07", chemical: "Indo Grease DG", bill_no: "398", supplier_code: "SC-03", supplier_name: "Sunrise Chemicals", qty_kg: 300, chemical_batch_no: "ELEF8336" },
  { date: "2026-10-07", chemical: "Myrobalam Powder", bill_no: "184", supplier_code: "MS-06", supplier_name: "M S A Trading Company", qty_kg: 3000, chemical_batch_no: "" },
  { date: "2026-10-08", chemical: "G.S. Powder (UCL)", bill_no: "4031610", supplier_code: "UC-18", supplier_name: "UCL Company Pvt Ltd South Africa", qty_kg: 20400, chemical_batch_no: "D-25/790,791,1033,1040,1041,1077,1042" },
  { date: "2026-10-10", chemical: "Sodium Formate", bill_no: "869", supplier_code: "AO-19", supplier_name: "ABC Overseas", qty_kg: 125, chemical_batch_no: "R8087 BS" },
  { date: "2026-10-10", chemical: "Lioderm-2 FB", bill_no: "205", supplier_code: "SC-20", supplier_name: "Success Chemical Company", qty_kg: 480, chemical_batch_no: "12003101K5" },
  { date: "2026-10-11", chemical: "Pungam Oil", bill_no: "143", supplier_code: "JB-21", supplier_name: "Jai Bharthath Oil Company", qty_kg: 780, chemical_batch_no: "" },
  { date: "2026-10-12", chemical: "Pungam Oil", bill_no: "293", supplier_code: "GK-22", supplier_name: "Gowtham Krishna Traders", qty_kg: 585, chemical_batch_no: "" },
  { date: "2026-10-14", chemical: "Sodium Formate", bill_no: "890", supplier_code: "AO-19", supplier_name: "ABC Overseas", qty_kg: 500, chemical_batch_no: "R808785" },
  { date: "2026-10-14", chemical: "Acetic Acid", bill_no: "363", supplier_code: "SC-04", supplier_name: "Sun Chemicals", qty_kg: 270, chemical_batch_no: "" },
  { date: "2026-10-14", chemical: "Hypo", bill_no: "363", supplier_code: "SC-23", supplier_name: "Sun Chemicals", qty_kg: 250, chemical_batch_no: "" },
  { date: "2026-10-14", chemical: "Oxalic Acid", bill_no: "363", supplier_code: "SC-24", supplier_name: "Sun Chemicals", qty_kg: 400, chemical_batch_no: "" },
  { date: "2026-10-16", chemical: "Sulphuric Acid", bill_no: "114", supplier_code: "MC-08", supplier_name: "MAK Chemicals", qty_kg: 1500, chemical_batch_no: "" },
  { date: "2026-10-16", chemical: "Powder Lime", bill_no: "310", supplier_code: "SR-11", supplier_name: "S R Leathers", qty_kg: 8130, chemical_batch_no: "" },
  { date: "2026-10-17", chemical: "Ammonium Chloride", bill_no: "371", supplier_code: "SC-29", supplier_name: "Sun Chemicals", qty_kg: 2000, chemical_batch_no: "" },
  { date: "2026-10-18", chemical: "Common Salt", bill_no: "854", supplier_code: "MS-27", supplier_name: "Mariappa Salt Traders", qty_kg: 25610, chemical_batch_no: "" },
  { date: "2026-10-20", chemical: "Sodium Bi-Sulphite", bill_no: "373", supplier_code: "SC-26", supplier_name: "Sun Chemicals", qty_kg: 500, chemical_batch_no: "" },
  { date: "2026-10-20", chemical: "Oxalic Acid", bill_no: "373", supplier_code: "SC-24", supplier_name: "Sun Chemicals", qty_kg: 100, chemical_batch_no: "" },
  { date: "2026-10-20", chemical: "Orgtan-540", bill_no: "421", supplier_code: "SC-07", supplier_name: "Sunrise Chemicals", qty_kg: 400, chemical_batch_no: "ELEK8455" },
  { date: "2026-10-20", chemical: "Indo Grease DG", bill_no: "421", supplier_code: "SC-03", supplier_name: "Sunrise Chemicals", qty_kg: 300, chemical_batch_no: "ELEF8338" },
  { date: "2026-10-20", chemical: "Myrobalam Powder", bill_no: "140", supplier_code: "ST-28", supplier_name: "Shadhiyah Traders", qty_kg: 2000, chemical_batch_no: "" },
  { date: "2026-10-22", chemical: "Benitan B04", bill_no: "427", supplier_code: "SC-01", supplier_name: "Sunrise Chemicals", qty_kg: 1500, chemical_batch_no: "18,20,21/08-26" },
  { date: "2026-10-26", chemical: "Myrobalam Powder", bill_no: "198", supplier_code: "MS-06", supplier_name: "M S A Trading Company", qty_kg: 3000, chemical_batch_no: "" },
  { date: "2026-10-26", chemical: "Powder Lime", bill_no: "322", supplier_code: "SR-11", supplier_name: "S R Leathers", qty_kg: 14100, chemical_batch_no: "" },
  { date: "2026-10-28", chemical: "Epsom Salt", bill_no: "311", supplier_code: "GK-13", supplier_name: "Gowtham Krishna Traders", qty_kg: 4000, chemical_batch_no: "" },
  { date: "2026-10-30", chemical: "Oropon GI", bill_no: "12", supplier_code: "BD-30", supplier_name: "Blue Diamond Leathers", qty_kg: 2000, chemical_batch_no: "" },
  // November 2026
  { date: "2026-11-02", chemical: "Orgtan-540", bill_no: "457", supplier_code: "SC-07", supplier_name: "Sunrise Chemicals", qty_kg: 500, chemical_batch_no: "ELEH 5455" },
  { date: "2026-11-02", chemical: "Liquid Glucose", bill_no: "4750", supplier_code: "SC-12", supplier_name: "SPRM Chemicals", qty_kg: 15000, chemical_batch_no: "" },
  { date: "2026-11-02", chemical: "G.S. Powder (UCL)", bill_no: "83", supplier_code: "GL-31", supplier_name: "Golden Lion Corporation", qty_kg: 9880, chemical_batch_no: "" },
  { date: "2026-11-05", chemical: "Soda Ash", bill_no: "45", supplier_code: "GC-17", supplier_name: "G.Packiuyasamy Chemicals", qty_kg: 1500, chemical_batch_no: "" },
  { date: "2026-11-10", chemical: "Benitan B04", bill_no: "481", supplier_code: "SC-01", supplier_name: "Sunrise Chemicals", qty_kg: 1500, chemical_batch_no: "18,20,21/08-26" },
  { date: "2026-11-10", chemical: "Benitan B05", bill_no: "481", supplier_code: "SC-02", supplier_name: "Sunrise Chemicals", qty_kg: 1000, chemical_batch_no: "37,38/09-26" },
  { date: "2026-11-12", chemical: "Sodium Sulphide Flakes", bill_no: "344", supplier_code: "EC-09", supplier_name: "Ellak Chemicals Industries", qty_kg: 2000, chemical_batch_no: "" },
  { date: "2026-11-12", chemical: "Lioderm-2 FB", bill_no: "236", supplier_code: "SC-20", supplier_name: "Success Chemical Company", qty_kg: 480, chemical_batch_no: "12003104K" },
  { date: "2026-11-12", chemical: "Sodium Bi-Sulphite", bill_no: "397", supplier_code: "SC-26", supplier_name: "Sun Chemicals", qty_kg: 1500, chemical_batch_no: "" },
  { date: "2026-11-12", chemical: "Indo Grease DG", bill_no: "486", supplier_code: "SC-03", supplier_name: "Sunrise Chemicals", qty_kg: 500, chemical_batch_no: "ELEH3465" },
  { date: "2026-11-12", chemical: "Orgtan-BSI", bill_no: "486", supplier_code: "SC-07", supplier_name: "Sunrise Chemicals", qty_kg: 100, chemical_batch_no: "" },
  { date: "2026-11-13", chemical: "Acetic Acid", bill_no: "398", supplier_code: "SC-04", supplier_name: "Sun Chemicals", qty_kg: 600, chemical_batch_no: "" },
  { date: "2026-11-13", chemical: "Sodium Sulphite", bill_no: "353", supplier_code: "SR-11", supplier_name: "S R Leathers", qty_kg: 400, chemical_batch_no: "" },
  { date: "2026-11-18", chemical: "G.S. Powder (UCL)", bill_no: "46", supplier_code: "MR-05", supplier_name: "M R Saleem Ahamed & Co", qty_kg: 6000, chemical_batch_no: "" },
  { date: "2026-11-21", chemical: "Myrobalam Powder", bill_no: "219", supplier_code: "MS-06", supplier_name: "M S A Trading Company", qty_kg: 3000, chemical_batch_no: "" },
  { date: "2026-11-21", chemical: "Ammonium Chloride", bill_no: "552", supplier_code: "HC-32", supplier_name: "Harini Chemicals", qty_kg: 2000, chemical_batch_no: "" },
  { date: "2026-11-21", chemical: "Sulphuric Acid", bill_no: "135", supplier_code: "MC-08", supplier_name: "MAK Chemicals", qty_kg: 500, chemical_batch_no: "" },
  { date: "2026-11-24", chemical: "Orgtan-540", bill_no: "519", supplier_code: "SC-07", supplier_name: "Sunrise Chemicals", qty_kg: 500, chemical_batch_no: "ELEF8324-ELEF8328" },
  { date: "2026-11-25", chemical: "BENITAN", bill_no: "519", supplier_code: "SC-02", supplier_name: "Sunrise Chemicals", qty_kg: 1000, chemical_batch_no: "43,46,47/11-25" },
  { date: "2026-11-25", chemical: "Epsom Salt", bill_no: "354", supplier_code: "GK-13", supplier_name: "Gowtham Krishna Traders", qty_kg: 5000, chemical_batch_no: "" },
  { date: "2026-11-25", chemical: "Powder Lime", bill_no: "379", supplier_code: "SR-11", supplier_name: "S R Leathers", qty_kg: 10020, chemical_batch_no: "" },
  { date: "2026-11-26", chemical: "Sulphuric Acid", bill_no: "136", supplier_code: "MC-08", supplier_name: "MAK Chemicals", qty_kg: 1000, chemical_batch_no: "" },
  { date: "2026-11-30", chemical: "Soll-90", bill_no: "748", supplier_code: "EM-15", supplier_name: "Essar Marketing", qty_kg: 500, chemical_batch_no: "b12611081151" },
  { date: "2026-11-30", chemical: "Duwet-NE", bill_no: "748", supplier_code: "EM-16", supplier_name: "Essar Marketing", qty_kg: 250, chemical_batch_no: "B12622111477" },
  // December 2026
  { date: "2026-12-02", chemical: "Benitan B05", bill_no: "543", supplier_code: "SC-02", supplier_name: "Sunrise Chemicals", qty_kg: 2000, chemical_batch_no: "46,47/11-25" },
  { date: "2026-12-03", chemical: "G.S. Powder (UCL)", bill_no: "502115919618.00", supplier_code: "UC-18", supplier_name: "South Africa UCL Company Pvt Ltd", qty_kg: 20400, chemical_batch_no: "163(6),850(127),851(449),1063(438)" },
  { date: "2026-12-08", chemical: "Sodium Formate", bill_no: "1160", supplier_code: "AO-19", supplier_name: "ABC Overseas", qty_kg: 250, chemical_batch_no: "265,553.00" },
  { date: "2026-12-08", chemical: "Powder Lime", bill_no: "399", supplier_code: "SR-11", supplier_name: "S R Leathers", qty_kg: 7940, chemical_batch_no: "" },
  { date: "2026-12-09", chemical: "G.S. Powder (UCL)", bill_no: "94", supplier_code: "GL-31", supplier_name: "Golden Lion Corporation", qty_kg: 1000, chemical_batch_no: "" },
  { date: "2026-12-11", chemical: "Myrobalam Powder", bill_no: "243", supplier_code: "MS-06", supplier_name: "M S A Trading Company", qty_kg: 3000, chemical_batch_no: "" },
  { date: "2026-12-11", chemical: "Orgtan-540", bill_no: "589", supplier_code: "SC-07", supplier_name: "Sunrise Chemicals", qty_kg: 500, chemical_batch_no: "000500/30" },
  { date: "2026-12-11", chemical: "Indo Grease DG", bill_no: "589", supplier_code: "SC-03", supplier_name: "Sunrise Chemicals", qty_kg: 500, chemical_batch_no: "ELEH8465" },
  { date: "2026-12-11", chemical: "Orgtan-BSI", bill_no: "589", supplier_code: "SC-07", supplier_name: "Sunrise Chemicals", qty_kg: 150, chemical_batch_no: "12/122261" },
];

/** Chemicals on the sheets that are not in the original master seed. */
export const SHEET_CHEMICALS: string[] = ["BENITAN"];

/** Suppliers used on the sheets that are not in the original master seed. */
export const SHEET_SUPPLIERS: { code: string; name: string; chemical_id: string }[] = [
  { code: "BD-30", name: "Blue Diamond Leathers", chemical_id: "Oropon GI" },
  { code: "GL-31", name: "Golden Lion Corporation", chemical_id: "G.S. Powder (UCL)" },
  { code: "HC-32", name: "Harini Chemicals", chemical_id: "Ammonium Chloride" },
];

export function ledger2026Patch(rows: Record<string, Row[]>) {
  const existingReceipts = rows.receipts ?? [];
  const receipts: Partial<Row>[] = RECEIPTS_2026.map((r) => {
    // Match an existing row even when its stored date is in another format or has day/month swapped.
    const match = existingReceipts.find((x) => {
      if (x.chemical_id !== r.chemical || Math.abs(Number(x.qty_kg) - r.qty_kg) >= 0.005) return false;
      const d = parseAnyDate(x.date);
      return d === r.date || swapDayMonth(d) === r.date;
    });
    return {
      id: match?.id ?? `l2026|${r.date}|${r.chemical}|${r.bill_no}|${r.qty_kg}`,
      date: r.date,
      chemical_id: r.chemical,
      bill_no: r.bill_no,
      supplier_code: r.supplier_code,
      supplier_name: r.supplier_name,
      rate_per_kg: Number(match?.rate_per_kg) || 0,
      qty_kg: r.qty_kg,
      remarks: match?.remarks ?? "",
      chemical_batch_no: r.chemical_batch_no,
      kg_per_bag: match?.kg_per_bag ?? null,
    };
  });

  const existingOpening = rows.opening_stock ?? [];
  const opening_stock: Partial<Row>[] = OPENING_SEP_2026.map((o) => {
    const match = existingOpening.find((x) => x.chemical_id === o.chemical);
    return {
      id: match?.id ?? o.chemical,
      chemical_id: o.chemical,
      stock_on_start: o.qty,
      start_date: LEDGER_2026_OPENING_DATE,
      opening_batch_no: match?.opening_batch_no ?? "",
      kg_per_bag: match?.kg_per_bag ?? null,
      supplier_code: match?.supplier_code ?? "",
      supplier_name: match?.supplier_name ?? "",
    };
  });

  const existingChemicals = rows.chemicals ?? [];
  const nextOrder = existingChemicals.reduce((a, x) => Math.max(a, Number(x.sort_order) || 0), 0);
  const chemicals: Partial<Row>[] = SHEET_CHEMICALS.filter(
    (name) => !existingChemicals.some((x) => x.id === name || x.name === name),
  ).map((name, i) => ({ id: name, name, min_level: 0, sort_order: nextOrder + i + 1, note: "From the Nov–Dec 2026 stock receipts sheet." }));

  const existingSuppliers = rows.suppliers ?? [];
  const suppliers: Partial<Row>[] = SHEET_SUPPLIERS.filter(
    (s) => !existingSuppliers.some((x) => x.code === s.code || x.id === s.code),
  ).map((s) => ({ id: s.code, code: s.code, name: s.name, chemical_id: s.chemical_id }));

  const existingMap = rows.supplier_map ?? [];
  const supplier_map: Partial<Row>[] = SHEET_SUPPLIERS.map((s) => ({
    id: `${s.chemical_id}|${s.code}`,
    chemical_id: s.chemical_id,
    supplier_code: s.code,
    priority: 1,
  })).filter((m) => !existingMap.some((x) => x.id === m.id));

  return { receipts, opening_stock, chemicals, suppliers, supplier_map };
}

/**
 * Fix receipt dates in the data already on the device:
 * - yyyy-mm-dd stays; DD-MM-YYYY / DD/MM/YYYY text becomes ISO (day first, as on the sheets);
 * - an ISO date whose day and month are swapped compared with the stock receipts sheet
 *   (same chemical, quantity and bill) is set to the sheet date;
 * - exact duplicates created by the two date forms are removed (same date, chemical, bill, qty).
 */
export function receiptDateFixPatch(existing: Receipt[]): { updates: Partial<Row>[]; removeIds: string[] } {
  const updates: Partial<Row>[] = [];
  const corrected: { row: Receipt; next: string }[] = [];
  for (const row of existing) {
    const raw = String(row.date ?? "").trim();
    let next = parseAnyDate(raw);
    if (next === raw) {
      const sheet = RECEIPTS_2026.find(
        (s) =>
          s.chemical === row.chemical_id &&
          Math.abs(Number(row.qty_kg) - s.qty_kg) < 0.005 &&
          (!String(row.bill_no ?? "").trim() || !s.bill_no || String(row.bill_no).trim() === s.bill_no),
      );
      if (sheet && sheet.date !== next && swapDayMonth(sheet.date) === next) next = sheet.date;
    }
    corrected.push({ row, next: next || raw });
    if (next && next !== raw) updates.push({ ...row, date: next });
  }

  // Remove duplicates that now share the same date, chemical, bill and quantity.
  const removeIds: string[] = [];
  const score = (r: Receipt) =>
    (Number(r.rate_per_kg) > 0 ? 1 : 0) + (String(r.chemical_batch_no || "").trim() ? 1 : 0) + (Number(r.kg_per_bag) > 0 ? 1 : 0) + (String(r.supplier_code || "").trim() ? 1 : 0);
  const keep = new Map<string, Receipt>();
  for (const { row, next } of corrected) {
    const bill = String(row.bill_no ?? "").trim();
    if (!bill || !next) continue;
    const k = `${next}|${row.chemical_id}|${bill}|${Number(row.qty_kg).toFixed(3)}`;
    const prev = keep.get(k);
    if (!prev) {
      keep.set(k, row);
      continue;
    }
    if (score(row) > score(prev)) {
      removeIds.push(prev.id);
      keep.set(k, row);
    } else {
      removeIds.push(row.id);
    }
  }
  const removed = new Set(removeIds);
  return { updates: updates.filter((u) => !removed.has(String(u.id))), removeIds };
}
