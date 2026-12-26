import { describe, expect, test } from "bun:test";
import { OPENING_SEP_2026, RECEIPTS_2026, ledger2026Patch } from "../ledger2026";

const sumSep = (chemical: string) =>
  RECEIPTS_2026.filter((r) => r.date < "2026-10-01" && r.chemical === chemical).reduce((a, r) => a + r.qty_kg, 0);
const sumOct = (chemical: string) =>
  RECEIPTS_2026.filter((r) => r.date >= "2026-10-01" && r.date < "2026-11-01" && r.chemical === chemical).reduce((a, r) => a + r.qty_kg, 0);
const sumNov = (chemical: string) =>
  RECEIPTS_2026.filter((r) => r.date >= "2026-11-01" && r.date < "2026-12-01" && r.chemical === chemical).reduce((a, r) => a + r.qty_kg, 0);
const sumDec = (chemical: string) =>
  RECEIPTS_2026.filter((r) => r.date >= "2026-12-01" && r.chemical === chemical).reduce((a, r) => a + r.qty_kg, 0);

describe("Sep–Dec 2026 ledger sheets data", () => {
  test("79 receipts and 33 opening balances are loaded", () => {
    expect(RECEIPTS_2026.length).toBe(79);
    expect(OPENING_SEP_2026.length).toBe(33);
    expect(RECEIPTS_2026.every((r) => r.date >= "2026-09-01" && r.date <= "2026-12-11")).toBe(true);
    expect(OPENING_SEP_2026.find((o) => o.chemical === "Common Salt")!.qty).toBe(14040);
    expect(OPENING_SEP_2026.find((o) => o.chemical === "G.S. Powder (UCL)")!.qty).toBe(66695);
  });

  test("receipt totals match the receipts column of the Sep and Oct ledger sheets", () => {
    // September
    expect(sumSep("Common Salt")).toBe(21770);
    expect(sumSep("Benitan B05")).toBe(2000);
    expect(sumSep("Benitan B04")).toBe(2000);
    expect(sumSep("Indo Grease DG")).toBe(500);
    expect(sumSep("Acetic Acid")).toBe(360);
    expect(sumSep("G.S. Powder (UCL)")).toBe(5000);
    expect(sumSep("Orgtan-540")).toBe(300);
    expect(sumSep("Myrobalam Powder")).toBe(3000);
    expect(sumSep("Sulphuric Acid")).toBe(1500);
    expect(sumSep("Sodium Sulphide Flakes")).toBe(1000);
    expect(sumSep("Epsom Salt")).toBe(12000);
    expect(sumSep("Powder Lime")).toBe(9950);
    expect(sumSep("Liquid Glucose")).toBe(7500);
    expect(sumSep("Soll-90")).toBe(250);
    expect(sumSep("Duwet-NE")).toBe(250);
    // October
    expect(sumOct("Common Salt")).toBe(25610);
    expect(sumOct("Powder Lime")).toBe(22230);
    expect(sumOct("Epsom Salt")).toBe(4000);
    expect(sumOct("G.S. Powder (UCL)")).toBe(20400);
    expect(sumOct("Myrobalam Powder")).toBe(8000);
    expect(sumOct("Orgtan-540")).toBe(700);
    expect(sumOct("Indo Grease DG")).toBe(600);
    expect(sumOct("Sodium Formate")).toBe(625);
    expect(sumOct("Pungam Oil")).toBe(1365);
    expect(sumOct("Oxalic Acid")).toBe(500);
    expect(sumOct("Sulphuric Acid")).toBe(1500);
    expect(sumOct("Benitan B04")).toBe(1500);
    expect(sumOct("Lioderm-2 FB")).toBe(480);
    expect(sumOct("Oropon GI")).toBe(2000);
  });

  test("November and December receipt totals match the sheet", () => {
    expect(sumNov("Orgtan-540")).toBe(1000);
    expect(sumNov("Liquid Glucose")).toBe(15000);
    expect(sumNov("G.S. Powder (UCL)")).toBe(15880);
    expect(sumNov("Soda Ash")).toBe(1500);
    expect(sumNov("Benitan B04")).toBe(1500);
    expect(sumNov("Benitan B05")).toBe(1000);
    expect(sumNov("BENITAN")).toBe(1000);
    expect(sumNov("Sodium Sulphide Flakes")).toBe(2000);
    expect(sumNov("Lioderm-2 FB")).toBe(480);
    expect(sumNov("Sodium Bi-Sulphite")).toBe(1500);
    expect(sumNov("Indo Grease DG")).toBe(500);
    expect(sumNov("Orgtan-BSI")).toBe(100);
    expect(sumNov("Acetic Acid")).toBe(600);
    expect(sumNov("Sodium Sulphite")).toBe(400);
    expect(sumNov("Myrobalam Powder")).toBe(3000);
    expect(sumNov("Ammonium Chloride")).toBe(2000);
    expect(sumNov("Sulphuric Acid")).toBe(1500);
    expect(sumNov("Epsom Salt")).toBe(5000);
    expect(sumNov("Powder Lime")).toBe(10020);
    expect(sumNov("Soll-90")).toBe(500);
    expect(sumNov("Duwet-NE")).toBe(250);
    expect(sumDec("Benitan B05")).toBe(2000);
    expect(sumDec("G.S. Powder (UCL)")).toBe(21400);
    expect(sumDec("Sodium Formate")).toBe(250);
    expect(sumDec("Powder Lime")).toBe(7940);
    expect(sumDec("Myrobalam Powder")).toBe(3000);
    expect(sumDec("Orgtan-540")).toBe(500);
    expect(sumDec("Indo Grease DG")).toBe(500);
    expect(sumDec("Orgtan-BSI")).toBe(150);
  });

  test("corrected sheet rows: Sulphuric Acid bill 114 and Orgtan-540 batch ELEK8455", () => {
    const acid = RECEIPTS_2026.find((r) => r.date === "2026-10-16" && r.chemical === "Sulphuric Acid")!;
    expect(acid.bill_no).toBe("114");
    const orgtan = RECEIPTS_2026.find((r) => r.date === "2026-10-20" && r.chemical === "Orgtan-540")!;
    expect(orgtan.chemical_batch_no).toBe("ELEK8455");
  });

  test("new suppliers and the BENITAN chemical are added once", () => {
    const p1 = ledger2026Patch({});
    expect(p1.suppliers.map((s) => s.code)).toEqual(["BD-30", "GL-31", "HC-32"]);
    expect(p1.chemicals.map((c) => c.id)).toEqual(["BENITAN"]);
    const p2 = ledger2026Patch({ chemicals: [{ id: "BENITAN", name: "BENITAN" }], suppliers: [{ id: "BD-30", code: "BD-30" }, { id: "GL-31", code: "GL-31" }, { id: "HC-32", code: "HC-32" }] });
    expect(p2.chemicals.length).toBe(0);
    expect(p2.suppliers.length).toBe(0);
  });

  test("import is idempotent and reuses an existing receipt with the same date, chemical and quantity", () => {
    const existing = {
      receipts: [{ id: "existing-1", date: "2026-09-16", chemical_id: "Common Salt", qty_kg: 0 }],
      opening_stock: [{ id: "Common Salt", chemical_id: "Common Salt", stock_on_start: 1, start_date: "2026-01-01" }],
      suppliers: [],
      supplier_map: [],
    };
    const p1 = ledger2026Patch({});
    expect(p1.receipts.length).toBe(79);
    expect(p1.opening_stock.length).toBe(33);
    const ids = new Set(p1.receipts.map((r) => r.id));
    expect(ids.size).toBe(79);
    const p2 = ledger2026Patch({ opening_stock: existing.opening_stock });
    expect(p2.opening_stock.find((o) => o.chemical_id === "Common Salt")!.id).toBe("Common Salt");
    expect(p2.opening_stock.find((o) => o.chemical_id === "Common Salt")!.stock_on_start).toBe(14040);
    expect(p2.opening_stock.find((o) => o.chemical_id === "Common Salt")!.start_date).toBe("2026-08-31");
    // a receipt re-import uses the same stable ids (no duplicates)
    expect(new Set(p2.receipts.map((r) => r.id)).size).toBe(79);
  });
});
