// Chemical recipes: a batch formula in parts.
export interface RecipeLine {
  chemical_id: string;
  parts: number;
  unit?: string;
}

export interface Recipe {
  id: string;
  name: string;
  stage: string;
  lines: RecipeLine[];
}

export function batchQuantities(recipe: Recipe, totalParts: number): Map<string, number> {
  const sum = recipe.lines.reduce((total, line) => total + Number(line.parts || 0), 0) || 1;
  const quantities = new Map<string, number>();
  for (const line of recipe.lines) {
    const parts = Number(line.parts || 0);
    quantities.set(line.chemical_id, Math.round((Number(totalParts || 1) * parts / sum) * 1000) / 1000);
  }
  return quantities;
}

export function recipeTotals(recipe: Recipe): number {
  return recipe.lines.reduce((total, line) => total + Number(line.parts || 0), 0);
}
