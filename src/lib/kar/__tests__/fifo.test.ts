import { describe, expect, test } from "bun:test";
import { allocationLabel, buildStockLedger, runFifo, usageSummary, type FifoInput } from "../fifo";
import type { Demand } from "../recipe";
import type { Chemical, ManualIssue, OpeningStock, Receipt } from "../types";

const chem: Chemical = { id: "Ammonium Chloride", name: "Ammonium Chloride", min_level: 0, sort_order: 1 };
const chemicals = [chem];

let seq = 0;
function receipt(id: string, date: string, qty: number, batch: string, kgPerBag = 50, supplier = "SC-29"): Receipt {
  return { id, date, chemical_id: chem.id, bill_no: `B-${id}`, supplier_code: supplier, supplier_name: "Sun Chemicals", rate_per_kg: 30, qty_kg: qty, chemical_batch_no: batch, kg_per_bag: kgPerBag, created_at: `2026-01-01T00:00:${String(++seq).padStart(2, "0")}` };
}
let dseq = 0;
function demand(date: string, qty: number, batchId = "b1", batchNo = "A513", stage = "deliming"): Demand {
  dseq++;
  return { key: `${batchId}|${date}|${dseq}`, date, batch_id: batchId, batch_no: batchNo, batch_seq: dseq, stage: stage as any, stage_label: stage, stage_index: 1, line_index: dseq, chemical_id: chem.id, qty };
}

describe("FIFO batch hand-over across receipts", () => {
  test("stock arrives oldest first; a need that ends a batch mid-day continues from the next arrived batch (old > new)", () => {
    const receipts = [receipt("r1", "2026-10-01", 100, "B-101", 50), receipt("r2", "2026-10-03", 100, "B-102", 50, "SC-30")];
    const demands = [demand("2026-10-02", 60), demand("2026-10-03", 70)];
    const input: FifoInput = { chemicals, openingStock: [], receipts, manualIssues: [], demands, asOf: "2026-10-31" };
    const f = runFifo(input);
    const batches = f.batchesByChem.get(chem.id)!;
    expect(batches.length).toBe(2);
    // 60 taken on 02-10 from B-101
    expect(batches[0].used).toBe(100); // 60 + 40 on 03-10
    expect(batches[0].balance).toBe(0);
    expect(batches[0].first_used_on).toBe("2026-10-02");
    expect(batches[0].empty_on).toBe("2026-10-03");
    expect(batches[0].status).toBe("Finished");
    expect(batches[0].bags_left).toBe(0);
    // remainder of 03-10 (30 kg) from B-102
    expect(batches[1].used).toBe(30);
    expect(batches[1].balance).toBe(70);
    expect(batches[1].first_used_on).toBe("2026-10-03");
    expect(batches[1].empty_on).toBeNull();
    expect(batches[1].status).toBe("In use");
    expect(batches[1].bags_left).toBe(2); // 100 kg = 2 bags; 30 kg used, bag 1 in use
    expect(batches[1].bag_in_use).toBe("Bag 1 of 2");
    const second = demands[1];
    expect(f.takenByDemand.get(second.key)).toBe(70);
    const allocs = f.allocationsByDemand.get(second.key)!;
    expect(allocs.length).toBe(2);
    expect(allocs[0].kg).toBe(40);
    expect(allocs[1].kg).toBe(30);
    expect(allocationLabel(allocs)).toBe("B-101 > B-102");
    expect(f.shortages.size).toBe(0);
  });

  test("opening stock is used before receipts", () => {
    const opening: OpeningStock = { id: chem.id, chemical_id: chem.id, stock_on_start: 50, start_date: "2026-09-01", opening_batch_no: "OPEN-1", kg_per_bag: 25, supplier_code: "SC-29", supplier_name: "Sun Chemicals" };
    const receipts = [receipt("r1", "2026-10-01", 100, "B-101")];
    const demands = [demand("2026-10-02", 80)];
    const f = runFifo({ chemicals, openingStock: [opening], receipts, manualIssues: [], demands, asOf: "2026-10-31" });
    const batches = f.batchesByChem.get(chem.id)!;
    expect(batches[0].type).toBe("opening");
    expect(batches[0].used).toBe(50);
    expect(batches[0].empty_on).toBe("2026-10-02");
    expect(batches[1].used).toBe(30);
    expect(allocationLabel(f.allocationsByDemand.get(demands[0].key))).toBe("OPEN-1 > B-101");
  });
});

describe('stock limit: "No stock" shortage logic', () => {
  const receipts = [receipt("r1", "2026-10-01", 50, "B-1", 25), receipt("r2", "2026-10-10", 100, "B-2", 50)];
  const d2 = demand("2026-10-02", 30, "b1", "A513");
  const d3 = demand("2026-10-03", 50, "b1", "A514"); // only 20 kg arrived → not taken at all
  const d4 = demand("2026-10-04", 20, "b2", "A515"); // takes the remaining 20
  const d5 = demand("2026-10-05", 30, "b2", "A516"); // nothing arrived → No stock
  const d6 = demand("2026-10-06", 10, "b2", "A517"); // No stock
  const d10 = demand("2026-10-10", 60, "b3", "A518"); // B-2 arrives this day
  const demands = [d2, d3, d4, d5, d6, d10];

  test("a need larger than arrived stock is not taken and is recorded as a shortage", () => {
    const f = runFifo({ chemicals, openingStock: [], receipts, manualIssues: [], demands, asOf: "2026-10-08" });
    const [b1, b2] = f.batchesByChem.get(chem.id)!;
    expect(b1.used).toBe(50); // 30 + 20, the 50 kg need on 03-10 was NOT taken
    expect(b1.empty_on).toBe("2026-10-04");
    expect(f.takenByDemand.get(d3.key)).toBeUndefined();
    expect(f.shortByDemand.get(d3.key)).toBe(50);
    expect(f.takenByDemand.get(d4.key)).toBe(20);
    expect(b2.status).toBe("Not yet received"); // receipt dated 10-10, as-of 08-10
    expect(b2.used).toBe(0);
    const s = f.shortages.get(chem.id)!;
    expect(s.kg_not_taken).toBe(90); // 50 + 30 + 10
    expect(s.days).toEqual(["2026-10-03", "2026-10-05", "2026-10-06"]);
    expect(s.first_day).toBe("2026-10-03");
    expect(s.last_day).toBe("2026-10-06");
    expect(s.stock_again_from).toBe("2026-10-10");
    expect(s.remark).toContain("90 kg not taken");
  });

  test("a future receipt is never used for an earlier need, and starts working on its own receipt date", () => {
    const f = runFifo({ chemicals, openingStock: [], receipts, manualIssues: [], demands, asOf: "2026-10-31" });
    const [b1, b2] = f.batchesByChem.get(chem.id)!;
    expect(b1.used).toBe(50);
    expect(b2.used).toBe(60);
    expect(b2.first_used_on).toBe("2026-10-10");
    expect(f.takenByDemand.get(d10.key)).toBe(60);
    expect(f.shortByDemand.get(d5.key)).toBe(30);
    // shortage total does not change when the later receipt arrives
    expect(f.shortages.get(chem.id)!.kg_not_taken).toBe(90);
  });

  test("manual issues take available stock and any remainder is a shortage", () => {
    const manual: ManualIssue[] = [
      { id: "m1", date: "2026-10-02", chemical_id: chem.id, qty_kg: 40, reason: "spill" },
      { id: "m2", date: "2026-10-02", chemical_id: chem.id, qty_kg: 30, reason: "sample" },
    ];
    const f = runFifo({ chemicals, openingStock: [], receipts: [receipt("r1", "2026-10-01", 50, "B-1")], manualIssues: manual, demands: [], asOf: "2026-10-31" });
    expect(f.takenByManual.get("m1")).toBe(40);
    expect(f.takenByManual.get("m2")).toBe(10);
    expect(f.shortByManual.get("m2")).toBe(20);
    expect(f.shortages.get(chem.id)!.kg_not_taken).toBe(20);
  });
});

describe("month opening = previous month closing", () => {
  const opening: OpeningStock = { id: chem.id, chemical_id: chem.id, stock_on_start: 100, start_date: "2026-09-01", opening_batch_no: "OPEN", kg_per_bag: 50, supplier_code: "SC-29", supplier_name: "Sun Chemicals" };
  const receipts = [receipt("r1", "2026-10-05", 50, "B-10", 50)];
  const manual: ManualIssue[] = [{ id: "m1", date: "2026-10-07", chemical_id: chem.id, qty_kg: 5, reason: "spill" }];
  const demands = [demand("2026-09-10", 30), demand("2026-10-06", 40), demand("2026-10-09", 15)];
  const args = { chemicals: [{ ...chem, min_level: 80 }], openingStock: [opening], receipts, manualIssues: manual, demands, asOf: "2026-12-31" };

  test("September closing flows into October opening and October closing into November", () => {
    const sep = buildStockLedger("2026-09", args.chemicals, args.openingStock, args.receipts, args.manualIssues, args.demands, args.asOf)[0];
    expect(sep.opening).toBe(0);
    expect(sep.opening_in_month).toBe(100); // stock on start date 01-09 is added in September
    expect(sep.issued_batches).toBe(30);
    expect(sep.closing).toBe(70);

    const oct = buildStockLedger("2026-10", args.chemicals, args.openingStock, args.receipts, args.manualIssues, args.demands, args.asOf)[0];
    expect(oct.opening).toBe(sep.closing);
    expect(oct.opening).toBe(70);
    expect(oct.receipts).toBe(50);
    expect(oct.issued_batches).toBe(55); // 40 + 15
    expect(oct.issued_manual).toBe(5);
    expect(oct.closing).toBe(60);
    expect(oct.status).toBe("LOW"); // 60 <= min level 80
    expect(oct.last_purchase_date).toBe("2026-10-05");
    expect(oct.last_rate).toBe(30);

    const nov = buildStockLedger("2026-11", args.chemicals, args.openingStock, args.receipts, args.manualIssues, args.demands, args.asOf)[0];
    expect(nov.opening).toBe(oct.closing);
    expect(nov.closing).toBe(60);
  });

  test("a receipt that arrives too late is not taken, and the ledger follows the same rule", () => {
    const late = [demand("2026-09-02", 120)]; // only 100 arrived → 120 not taken
    const sep = buildStockLedger("2026-09", [{ ...chem, min_level: 80 }], [opening], [], [], late, "2026-12-31")[0];
    expect(sep.issued_batches).toBe(0);
    expect(sep.closing).toBe(100);
  });

  test("usage summary: used on date, in month and before the month", () => {
    const u = usageSummary("2026-10-06", "2026-10", chemicals, [opening], receipts, manual, demands, "2026-12-31")[0];
    expect(u.used_on_date).toBe(40);
    expect(u.used_in_month).toBe(55);
    expect(u.used_before_month).toBe(30);
  });
});
