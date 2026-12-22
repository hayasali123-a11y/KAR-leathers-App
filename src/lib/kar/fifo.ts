// FIFO cost for a finished unit or batch.
import type { StockMovement } from "@/lib/kar/types";

export interface FifoLayer {
  itemId: string;
  qty: number;
  unitCost: number;
  date: string;
}

/** Consumes stock in date order and returns the cost of the quantities used. */
export function fifoCost(layers: FifoLayer[], quantity: number): { qty: number; cost: number } {
  let remaining = Math.max(0, Number(quantity) || 0);
  let cost = 0;
  const used = layers
    .filter((layer) => layer.qty > 0)
    .sort((a, b) => a.date.localeCompare(b.date));

  for (const layer of used) {
    if (remaining <= 0) break;
    const take = Math.min(remaining, layer.qty);
    cost += take * layer.unitCost;
    remaining -= take;
  }

  return { qty: Number(quantity) || 0, cost: Math.round(cost * 100) / 100 };
}

/** Build FIFO layers from dated movements for one item. */
export function buildLayers(movements: StockMovement[]): FifoLayer[] {
  return movements
    .filter((movement) => Number(movement.quantity) > 0)
    .map((movement) => ({
      itemId: movement.item_id,
      qty: Number(movement.quantity),
      unitCost: Number(movement.unit_cost || 0),
      date: movement.date,
    }));
}
