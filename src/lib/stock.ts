// Puts sold quantities back into inventory when a sale is removed or changed.
// Works offline too: the stock movement is queued and sent when the phone is back online.

import { supabase } from "@/integrations/supabase/client";
import { writeOrQueue, invalidateCache } from "@/lib/offline/sync";

export type StockLine = { item_id?: string | null; quantity: number | string };

type SaleLine = StockLine & { id: string; sale_id: string };

/**
 * All sold lines of the given receipts. Asks the server first (so nothing is missed even when
 * the phone only holds part of the history), and falls back to what is stored on the phone.
 */
export async function loadSaleLines<T extends SaleLine>(saleIds: string[], local: T[]): Promise<T[]> {
  const fromLocal = () => local.filter((l) => saleIds.includes(l.sale_id));
  if (!saleIds.length) return [];
  if (typeof navigator !== "undefined" && !navigator.onLine) return fromLocal();
  try {
    const out: T[] = [];
    for (let i = 0; i < saleIds.length; i += 40) {
      const part = saleIds.slice(i, i + 40);
      const res = await Promise.race([
        supabase.from("sale_items").select("*").in("sale_id", part) as any,
        new Promise<any>((_, rej) => setTimeout(() => rej(new Error("timeout")), 6000)),
      ]);
      if (!res || res.error || !res.data) return fromLocal();
      out.push(...(res.data as T[]));
    }
    return out;
  } catch {
    return fromLocal();
  }
}

/**
 * Add the quantities of these sold lines back to stock.
 * Lines that are not linked to an inventory item (services, custom lines) are ignored.
 * Returns true when it reached the server, false when it was queued offline.
 */
export async function restoreStock(
  lines: StockLine[],
  note: string,
  userId?: string | null,
  knownItemIds?: Set<string> | null,
): Promise<boolean> {
  const totals = new Map<string, number>();
  for (const l of lines) {
    if (!l.item_id) continue;
    if (knownItemIds && !knownItemIds.has(l.item_id)) continue; // item was deleted from inventory
    const q = Number(l.quantity) || 0;
    if (q > 0) totals.set(l.item_id, (totals.get(l.item_id) ?? 0) + q);
  }
  if (!totals.size) return true;
  const payload = [...totals].map(([item_id, change]) => ({
    id: crypto.randomUUID(), item_id, change, reason: "return", note, created_by: userId ?? null,
  }));
  const online = await writeOrQueue({ kind: "insert", table: "stock_movements", payload });
  invalidateCache("inventory_items");
  return online;
}