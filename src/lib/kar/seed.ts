// Seed data for a fresh local instance: chemicals, processes and one recipe.
import type { Recipe } from "@/lib/kar/recipe";

export const SEED_CHEMICALS = [
  { id: "chem-caoh", name: "Slaked Lime", category: "alkali", unit: "kg", rate: 28 },
  { id: "chem-hcl", name: "Hydrochloric Acid", category: "acid", unit: "ltr", rate: 95 },
  { id: "chem-soda", name: "Washing Soda", category: "alkali", unit: "kg", rate: 22 },
  { id: "chem-urea", name: "Urea", category: "nitrogen", unit: "kg", rate: 30 },
] as const;

export const SEED_RECIPES: Recipe[] = [
  {
    id: "recipe-skimming",
    name: "Skimming Bath",
    stage: "crushing",
    lines: [
      { chemical_id: "chem-caoh", parts: 10, unit: "kg" },
      { chemical_id: "chem-soda", parts: 2, unit: "kg" },
    ],
  },
];

export const SEED_PROCESSES = ["raw", "crushing", "wetting", "pulping", "drying", "tanning", "retanning", "finishing"] as const;
