// Tests for the FIFO cost calculation.
import { describe, expect, test } from "bun:test";

import { buildLayers, fifoCost } from "@/lib/kar/fifo";
import type { StockMovement } from "@/lib/kar/types";

const movements: StockMovement[] = [
  { id: "1", item_id: "raw", date: "2026-12-01", quantity: 10, unit_cost: 100, kind: "purchase", reference: null },
  { id: "2", item_id: "raw", date: "2026-12-05", quantity: 10, unit_cost: 120, kind: "purchase", reference: null },
];

describe("fifo", () => {
  test("consumes the oldest layer first", () => {
    expect(fifoCost(buildLayers(movements), 15)).toEqual({ qty: 15, cost: 1300 });
  });

  test("consumes fully when quantity exceeds layers", () => {
    expect(fifoCost(buildLayers(movements), 25)).toEqual({ qty: 25, cost: 2200 });
  });

  test("a zero quantity costs nothing", () => {
    expect(fifoCost(buildLayers(movements), 0)).toEqual({ qty: 0, cost: 0 });
  });
});
