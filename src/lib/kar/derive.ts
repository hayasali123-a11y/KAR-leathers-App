/** Shared derivations used by several screens. */
import { calcBatches, buildDemands, buildPickKeys, type BatchCalc, type Demand, type PickKeyInfo } from "./recipe";
import type { Batch, BatchLot, Chemical, FactorySettings, Holiday, RecipeLine, Soaking } from "./types";
import { defaultFactorySettings } from "./seed";

export interface TanneryData {
  chemicals: Chemical[];
  holidays: Holiday[];
  pickKeys: PickKeyInfo[];
  keyIndex: Map<string, PickKeyInfo>;
  calcs: BatchCalc[];
  demands: Demand[];
  settings: { batch_prefix: string; batch_start: number };
  recipes: RecipeLine[];
}

export function tally(rows: Record<string, any[]>): TanneryData {
  const chemicals = ([...(rows.chemicals ?? [])] as Chemical[]).sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0));
  const holidays = ((rows.holidays ?? []) as Holiday[]).filter((h) => h.skip !== false);
  const soakings = (rows.soakings ?? []) as Soaking[];
  const batches = (rows.batches ?? []) as Batch[];
  const batchLots = (rows.batch_lots ?? []) as BatchLot[];
  const recipes = (rows.recipe_lines ?? []) as RecipeLine[];
  const pickKeys = buildPickKeys(soakings);
  const keyIndex = new Map(pickKeys.map((k) => [k.key, k]));
  const calcs = calcBatches(batches, batchLots, soakings, holidays);
  const demands = buildDemands(batches, batchLots, soakings, recipes, chemicals, holidays);
  const s = (rows.settings ?? []).find((r: any) => r.id === "app");
  return {
    chemicals,
    holidays,
    pickKeys,
    keyIndex,
    calcs,
    demands,
    recipes,
    settings: { batch_prefix: s?.batch_prefix || "A", batch_start: Number(s?.batch_start) || 513 },
  };
}

export function fifoBase(rows: Record<string, any[]>, data: TanneryData) {
  return {
    chemicals: data.chemicals,
    openingStock: (rows.opening_stock ?? []) as any[],
    receipts: (rows.receipts ?? []) as any[],
    manualIssues: (rows.manual_issues ?? []) as any[],
    demands: data.demands,
  };
}

export function getFactorySettings(rows: Record<string, any[]>): FactorySettings {
  const s = (rows.factory_settings ?? []).find((r: any) => r.id === "main");
  return { id: "main", ...defaultFactorySettings(), ...(s ?? {}) } as FactorySettings;
}

export function sortWorkers(rows: Record<string, any[]>): any[] {
  return [...(rows.workers ?? [])].sort((a, b) => (a.serial ?? 0) - (b.serial ?? 0) || String(a.name).localeCompare(String(b.name)));
}

export function monthOfDate(date: string | null | undefined): string {
  return (date ?? "").slice(0, 7);
}

/** Supplier + chemical code suggestions for receipts. */
export function suppliersForChemical(rows: Record<string, any[]>, chemicalId: string) {
  const map = (rows.supplier_map ?? [])
    .filter((m: any) => m.chemical_id === chemicalId)
    .sort((a: any, b: any) => (a.priority ?? 0) - (b.priority ?? 0));
  const out: { code: string; name: string; chemical_id: string }[] = [];
  for (const m of map) {
    const s = (rows.suppliers ?? []).find((x: any) => x.code === m.supplier_code || x.id === m.supplier_code);
    if (s) out.push({ code: s.code, name: s.name, chemical_id: s.chemical_id });
  }
  return out;
}
