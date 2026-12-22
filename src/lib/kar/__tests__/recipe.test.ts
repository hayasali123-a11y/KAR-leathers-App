// Tests for chemical recipes.
import { describe, expect, test } from "bun:test";

import { batchQuantities, recipeTotals } from "@/lib/kar/recipe";

const recipe = {
  id: "r1",
  name: "Skimming Bath",
  stage: "crushing",
  lines: [
    { chemical_id: "caoh", parts: 10, unit: "kg" },
    { chemical_id: "soda", parts: 2, unit: "kg" },
  ],
};

describe("recipe", () => {
  test("recipeTotals sums the parts", () => {
    expect(recipeTotals(recipe)).toBe(12);
  });

  test("batchQuantities scales the formula", () => {
    expect(batchQuantities(recipe, 24).get("caoh")).toBe(20);
    expect(batchQuantities(recipe, 24).get("soda")).toBe(4);
  });
});
