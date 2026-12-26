import { describe, expect, test } from "bun:test";
import { parseAnyDate, swapDayMonth } from "../receiptDates";
import { receiptDateFixPatch, RECEIPTS_2026 } from "../ledger2026";
import type { Receipt } from "../types";

describe("receipt date formats (DD-MM-YYYY / MM-DD-YYYY)", () => {
  test("parse day-first text, month-first text when the day is over 12, and ISO", () => {
    expect(parseAnyDate("18-10-2026")).toBe("2026-10-18");
    expect(parseAnyDate("01-09-2026")).toBe("2026-09-01");
    expect(parseAnyDate("7/9/2026")).toBe("2026-09-07");
    expect(parseAnyDate("7.9.2026")).toBe("2026-09-07");
    expect(parseAnyDate("10/25/2026")).toBe("2026-10-25");
    expect(parseAnyDate("2026-10-09")).toBe("2026-10-09");
    expect(parseAnyDate("2026/10/09")).toBe("2026-10-09");
    expect(parseAnyDate("31-02-2026")).toBe("");
    expect(parseAnyDate("not a date")).toBe("");
    expect(parseAnyDate("")).toBe("");
  });

  test("swap day and month", () => {
    expect(swapDayMonth("2026-10-09")).toBe("2026-09-10");
    expect(swapDayMonth("2026-09-10")).toBe("2026-10-09");
    expect(swapDayMonth("2026-10-25")).toBe("");
    expect(swapDayMonth("18-10-2026")).toBe("");
  });

  test("repair: DD-MM-YYYY text becomes ISO, swapped ISO uses the sheet date, duplicates are removed", () => {
    const base: Omit<Receipt, "id" | "date" | "chemical_id" | "bill_no" | "qty_kg"> = {
      org_id: "",
      supplier_code: "MS-27",
      supplier_name: "Mariappa Salt Traders",
      rate_per_kg: 0,
      remarks: "",
      kg_per_bag: 50,
      chemical_batch_no: "",
    };
    const rows: Receipt[] = [
      { ...base, id: "a", date: "18-10-2026", chemical_id: "Common Salt", bill_no: "854", qty_kg: 25610 },
      { ...base, id: "b", date: "2026-10-18", chemical_id: "Common Salt", bill_no: "854", qty_kg: 25610 },
      { ...base, id: "c", date: "2026-07-09", chemical_id: "Sulphuric Acid", bill_no: "93", qty_kg: 1500 },
      { ...base, id: "d", date: "2026-09-05", chemical_id: "Orgtan-540", bill_no: "339", supplier_code: "SC-07", qty_kg: 300 },
    ];
    const patch = receiptDateFixPatch(rows);
    expect(patch.updates.map((u) => [u.id, u.date])).toEqual([
      ["a", "2026-10-18"],
      ["c", "2026-09-07"],
    ]);
    expect(patch.removeIds).toEqual(["b"]);
    // an already correct ISO date stays unchanged (not listed in updates)
    expect(patch.updates.some((u) => u.id === "d")).toBe(false);
  });

  test("the sheet receipts are all valid ISO dates", () => {
    for (const r of RECEIPTS_2026) expect(parseAnyDate(r.date)).toBe(r.date);
    expect(RECEIPTS_2026.length).toBe(79);
  });
});
