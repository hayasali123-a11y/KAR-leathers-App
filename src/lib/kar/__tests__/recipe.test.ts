import { describe, expect, test } from "bun:test";
import { bagsFor, getRoundingDp, nextBatchNumber, partLetter, round1, round2, round0, roundKg, roundUp0, setRoundingDp, suggestSupplierCode } from "../codes";
import { buildPickKeys, calcBatch, lotSummary, recipeQty, recipeQtyBasis, separatedBatchIds, validateBatchLots } from "../recipe";
import type { Batch, BatchLot, RecipeLine, Soaking } from "../types";

describe("0.01 kg chemical rounding and bag rounding", () => {
  test("round to one decimal place", () => {
    expect(round1(1.568)).toBe(1.6);
    expect(round1(1.56)).toBe(1.6);
    expect(round1(2.044)).toBe(2);
    expect(round1(0.15)).toBe(0.2);
    expect(round1(0.04)).toBe(0);
    expect(round0(11999.88)).toBe(12000);
    expect(roundUp0(157.5)).toBe(158);
    expect(roundUp0(150)).toBe(150);
  });
  test("round to two decimal places, half up (chemical kg)", () => {
    expect(round2(1.005)).toBe(1.01);
    expect(round2(8073.539)).toBe(8073.54);
    expect(round2(0.005)).toBe(0.01);
    expect(round2(-1.005)).toBe(-1.01);
    expect(round2(1396.245625)).toBe(1396.25);
  });
  test("bags = roundup(qty / kg per bag)", () => {
    expect(bagsFor(500, 50)).toBe(10);
    expect(bagsFor(501, 50)).toBe(11);
    expect(bagsFor(0, 50)).toBe(0);
    expect(bagsFor(100, 0)).toBe(0);
  });
  test("chemical kg rounding is an option (0–4 decimals, default 2, half up)", () => {
    expect(getRoundingDp()).toBe(2);
    expect(roundKg(1.005)).toBe(1.01);
    expect(setRoundingDp(0)).toBe(0);
    expect(roundKg(2.5)).toBe(3);
    expect(roundKg(2.4)).toBe(2);
    setRoundingDp(1);
    expect(roundKg(1.25)).toBe(1.3);
    setRoundingDp(3);
    expect(roundKg(1.23456)).toBe(1.235);
    setRoundingDp(4);
    expect(roundKg(12.34565)).toBe(12.3457);
    expect(setRoundingDp(9)).toBe(2); // out of range falls back to 2
    expect(getRoundingDp()).toBe(2);
    setRoundingDp(0);
    // recipe quantities follow the selected rounding option
    const keys = new Map(buildPickKeys([{ id: "s1", date: "2026-10-01", lot_id: "lot1", lot_no: "L61", grade: "III", pieces: 10, soaking_wt_kg: 1000 }] as Soaking[]).map((k) => [k.key, k]));
    const batch: Batch = { id: "b1", batch_no: "A513", batch_seq: 513, date: "2026-10-01", flesh_wt_kg: 500 };
    const bl: BatchLot[] = [{ id: "l1", batch_id: "b1", lot_key: "L61 A III", lot_id: "lot1", lot_no: "L61", soak_date: "2026-10-01", part: "A", grade: "III", pieces: 10, position: 1 }];
    const c = calcBatch(batch, bl, keys);
    const line: RecipeLine = { id: "r1", section: "Beamhouse", stage: "soaking", stage_label: "Soaking", container: "Pit", chemical_id: "Soll-90", pct_basis: "Soaking Wt", pct_i: 0.1, pct_ii: 0.1, pct_iii: 0.1, pct_iv: 0.1, pct_heavy: 0.1, time_i: null, time_ii: null, time_iii: null, time_iv: null, time_heavy: null, usual_supplier_code: null, sort_order: 1, needs_confirm: true };
    setRoundingDp(0);
    expect(recipeQty(c, line)).toBe(1); // 1000 kg × 0.1% = 1
    setRoundingDp(3);
    expect(recipeQty(c, { ...line, pct_i: 0.1234, pct_ii: 0.1234, pct_iii: 0.1234, pct_iv: 0.1234, pct_heavy: 0.1234 })).toBe(1.234);
    setRoundingDp(2);
  });
});

describe("part letters, pick keys and batch calculation", () => {
  const soakings: Soaking[] = [
    { id: "s1", date: "2026-10-01", lot_id: "lot1", lot_no: "L61", grade: "III", pieces: 100, soaking_wt_kg: 1000 },
    { id: "s2", date: "2026-10-01", lot_id: "lot1", lot_no: "L61", grade: "II", pieces: 50, soaking_wt_kg: 500 },
    { id: "s3", date: "2026-10-05", lot_id: "lot1", lot_no: "L61", grade: "III", pieces: 80, soaking_wt_kg: 720 },
  ];
  test("same lot + same date = same letter, a new date = the next letter", () => {
    const keys = buildPickKeys(soakings);
    expect(keys.map((k) => k.key).sort()).toEqual(["L61 A II", "L61 A III", "L61 B III"]);
    const a3 = keys.find((k) => k.key === "L61 A III")!;
    expect(a3.pieces).toBe(100);
    expect(a3.avg).toBe(10);
    expect(a3.avg_lb_pc).toBeCloseTo(22.046, 3);
    expect(partLetter(0)).toBe("A");
    expect(partLetter(25)).toBe("Z");
    expect(partLetter(26)).toBe("AA");
  });

  test("lot register auto columns", () => {
    const s = lotSummary(
      { id: "lot1", lot_no: "L61", received_date: "2026-09-30", hide_supplier_code: "RS-09", hide_supplier_name: "Gafoor Traders", invoice_no: "1", invoice_date: "2026-09-30", total_pieces: 300 },
      soakings,
    );
    expect(s.soaked_to_date).toBe(230);
    expect(s.balance_pieces).toBe(70);
    expect(s.soakings_so_far).toBe(2);
  });

  test("mixed-grade batch: soaking wt from each key's average, flesh % and grade mix", () => {
    const keys = new Map(buildPickKeys(soakings).map((k) => [k.key, k]));
    const batch: Batch = { id: "b1", batch_no: "A513", batch_seq: 513, date: "2026-10-01", flesh_wt_kg: 750 };
    const bl: BatchLot[] = [
      { id: "l1", batch_id: "b1", lot_key: "L61 A III", lot_id: "lot1", lot_no: "L61", soak_date: "2026-10-01", part: "A", grade: "III", pieces: 100, position: 1 },
      { id: "l2", batch_id: "b1", lot_key: "L61 A II", lot_id: "lot1", lot_no: "L61", soak_date: "2026-10-01", part: "A", grade: "II", pieces: 50, position: 2 },
    ];
    const c = calcBatch(batch, bl, keys);
    expect(c.total_pieces).toBe(150);
    expect(c.soaking_wt).toBe(1500);
    expect(c.flesh_pct).toBeCloseTo(50, 6);
    expect(c.gradesLabel).toBe("II, III");
    expect(c.lots[0].soaking_wt).toBe(1000);
    expect(c.lots[1].soaking_wt).toBe(500);
    expect(c.lots[0].flesh_wt).toBeCloseTo(500, 6);
    expect(c.lots[1].flesh_wt).toBeCloseTo(250, 6);

    // Flesh-weight recipe line: each grade gets its own % on its own share
    const fleshLine: RecipeLine = {
      id: "r1", section: "Beamhouse", stage: "deliming", stage_label: "De-Liming", container: "Drum", chemical_id: "Ammonium Chloride",
      pct_basis: "Flesh Wt", pct_i: 1.2, pct_ii: 1, pct_iii: 0.7, pct_iv: 0.6, pct_heavy: 1,
      time_i: 20, time_ii: 20, time_iii: 15, time_iv: 15, time_heavy: 20, usual_supplier_code: "SC-29", sort_order: 1, needs_confirm: true,
    };
    // III: 500 kg × 0.7% = 3.5 ; II: 250 kg × 1% = 2.5 → 6.0
    expect(recipeQtyBasis(c, fleshLine)).toBe(6);

    // Soaking-weight line: all of the 1500 kg soaked weight
    const soakLine: RecipeLine = { ...fleshLine, id: "r2", stage: "soaking", pct_basis: "Soaking Wt", pct_i: 0.1, pct_ii: 0.1, pct_iii: 0.1, pct_iv: 0.1, pct_heavy: 0.1 };
    expect(recipeQtyBasis(c, soakLine)).toBe(1.5);
    expect(recipeQty(c, soakLine)).toBe(1.5);
    expect(recipeQtyBasis(c, { ...soakLine, pct_i: 1.4, pct_ii: 1.4, pct_iii: 1.4, pct_iv: 1.4, pct_heavy: 1.4 })).toBe(21);
  });

  test("Part 2 Log: a batch is separated only when its lot-key is split across batches or two parts are mixed in one batch", () => {
    const keys = new Map(buildPickKeys(soakings).map((k) => [k.key, k]));
    const b1: Batch = { id: "b1", batch_no: "A513", batch_seq: 513, date: "2026-10-01", flesh_wt_kg: 500 };
    const b2: Batch = { id: "b2", batch_no: "A514", batch_seq: 514, date: "2026-10-05", flesh_wt_kg: 360 };
    const separateParts: BatchLot[] = [
      { id: "x1", batch_id: "b1", lot_key: "L61 A III", lot_id: "lot1", lot_no: "L61", soak_date: "2026-10-01", part: "A", grade: "III", pieces: 60, position: 1 },
      { id: "x2", batch_id: "b2", lot_key: "L61 B III", lot_id: "lot1", lot_no: "L61", soak_date: "2026-10-05", part: "B", grade: "III", pieces: 80, position: 1 },
    ];
    // each lot-key is whole and in one batch: nothing hidden
    expect(separatedBatchIds([calcBatch(b1, separateParts, keys), calcBatch(b2, separateParts, keys)], separateParts).size).toBe(0);

    // same lot-key split across two batches: both are separated
    const splitKey: BatchLot[] = [
      { ...separateParts[0], pieces: 50 },
      { id: "x3", batch_id: "b2", lot_key: "L61 A III", lot_id: "lot1", lot_no: "L61", soak_date: "2026-10-01", part: "A", grade: "III", pieces: 40, position: 1 },
    ];
    expect([...separatedBatchIds([calcBatch(b1, splitKey, keys), calcBatch(b2, splitKey, keys)], splitKey)].sort()).toEqual(["b1", "b2"]);

    // two parts of the same lot in one batch: separated
    const mixed: BatchLot[] = [separateParts[0], { ...separateParts[1], batch_id: "b1" }];
    expect(separatedBatchIds([calcBatch(b1, mixed, keys)], mixed).has("b1")).toBe(true);
  });

  test("batch entry validation: pieces cannot exceed the soaked balance of a lot-key", () => {
    const keys = new Map(buildPickKeys(soakings).map((k) => [k.key, k]));
    const existing: BatchLot[] = [
      { id: "l1", batch_id: "b1", lot_key: "L61 A III", lot_id: "lot1", lot_no: "L61", soak_date: "2026-10-01", part: "A", grade: "III", pieces: 70, position: 1 },
    ];
    expect(validateBatchLots([{ lot_key: "L61 A III", pieces: 30 }], keys, existing, "b2").ok).toBe(true);
    const bad = validateBatchLots([{ lot_key: "L61 A III", pieces: 31 }], keys, existing, "b2");
    expect(bad.ok).toBe(false);
    expect(bad.errors[0]).toContain("exceeds");
    // editing the same batch does not count its own pieces twice
    expect(validateBatchLots([{ lot_key: "L61 A III", pieces: 100 }], keys, existing, "b1").ok).toBe(true);
    expect(validateBatchLots([{ lot_key: "L61 A III", pieces: 5 }, { lot_key: "L61 A II", pieces: 5 }, { lot_key: "L61 B III", pieces: 5 }, { lot_key: "L61 A III", pieces: 1 }], keys, [], null).ok).toBe(false);
  });
});

describe("codes", () => {
  test("batch numbers continue in entry order from the configured start", () => {
    expect(nextBatchNumber("A", 513, [])).toEqual({ seq: 513, batch_no: "A513" });
    expect(nextBatchNumber("A", 513, [513, 514])).toEqual({ seq: 515, batch_no: "A515" });
    expect(nextBatchNumber("B", 1, [])).toEqual({ seq: 1, batch_no: "B1" });
  });
  test("supplier code from the name; one code per supplier + chemical pair", () => {
    const existing = [
      { id: "SC-25", code: "SC-25", name: "SUN CHEMICALS", chemical_id: "Common Salt" },
      { id: "GT-01", code: "GT-01", name: "GAFOOR TRADERS", chemical_id: "Common Salt" },
    ];
    expect(suggestSupplierCode("Gafoor Traders", "Common Salt", existing)).toBe("GT-01");
    expect(suggestSupplierCode("Gafoor Traders", "Powder Lime", existing)).toBe("GT-02");
    expect(suggestSupplierCode("Sun Chemicals", "Acetic Acid", existing)).toBe("SC-26");
    expect(suggestSupplierCode("New Hide Co", "Epsom Salt", existing)).toBe("NH-01");
  });
});
