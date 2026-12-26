/**
 * Legacy service sales → virtual tokens.
 *
 * Before the Token tab existed, Consulting and Water-bottle sales were rung up
 * as ordinary POS bills. Wherever the app shows token history or token totals
 * (History, Ledger, Dashboard, day close), those old bills are folded in as
 * "virtual tokens" derived from their sale_items — no data is rewritten, they
 * just read like tokens, up to and including the last date.
 *
 * This only touches historical bills: the Tokens tab owns these services now,
 * and the POS grid hides them so the same sale can never be rung up twice.
 */
import { supabase } from "@/integrations/supabase/client";
import { cacheGet } from "@/lib/offline/db";
import { localDay } from "@/lib/format";

const SERVICES = ["consulting", "water bottle"];
const isService = (name: string | null | undefined) =>
  !!name && SERVICES.includes(String(name).trim().toLowerCase());

/** Same shape as the Tok rows the pages already render. */
export type VirtualTok = {
  id: string;
  /** POS bill this virtual token was derived from, for de-duplication. */
  sale_id: string;
  token_no: string;
  day: string;
  seq: number;
  customer_id: string | null;
  customer_name: string | null;
  customer_phone: string | null;
  service: string;
  amount: number;
  quantity: number;
  payment_method: string;
  created_at: string;
  item_id: string | null;
  virtual: true;
};

/**
 * Load qualifying service lines from old POS bills and shape them as tokens.
 * Server-first with a cache fallback, mirroring how the pages read tokens.
 *
 * Without an explicit window it reads the last 90 days — scanning every bill
 * since forever made History crawl as data grew, and no screen shows virtual
 * tokens older than that (real tokens keep their own full history).
 */
export async function loadVirtualTokens(
  fromDay?: string,
  toDay?: string,
): Promise<VirtualTok[]> {
  if (!fromDay && !toDay) fromDay = localDay(Date.now() - 89 * 86400000);
  type Line = { sale_id: string; name: string; quantity: number; unit_price: number; line_total: number; item_id?: string | null };
  type Sale = { id: string; customer_id: string | null; customer_name: string | null; payment_method: string; created_at: string };

  let sales: Sale[] = [];
  let lines: Line[] = [];

  if (typeof navigator === "undefined" || navigator.onLine) {
    try {
      let q = supabase.from("sales").select("id,customer_id,customer_name,payment_method,created_at").order("created_at", { ascending: true });
      if (fromDay) q = q.gte("created_at", new Date(fromDay + "T00:00:00").toISOString());
      if (toDay) q = q.lt("created_at", new Date(new Date(toDay + "T00:00:00").getTime() + 86400000).toISOString());
      const s = await q;
      if (!s.error) sales = (s.data ?? []) as Sale[];
      if (sales.length) {
        const ids = sales.map((x) => x.id);
        const fetched: Line[] = [];
        for (let i = 0; i < ids.length; i += 80) {
          const r = await supabase.from("sale_items").select("sale_id,name,quantity,unit_price,line_total,item_id").in("sale_id", ids.slice(i, i + 80));
          if (r.error) break;
          fetched.push(...((r.data ?? []) as Line[]));
        }
        lines = fetched;
      }
    } catch { /* fall through to cache */ }
  }

  if (!sales.length) {
    const cachedSales = ((await cacheGet("sales")) ?? []) as any[];
    const cachedItems = ((await cacheGet("sale_items")) ?? []) as any[];
    sales = cachedSales
      .filter((s) => {
        const d = localDay(s.created_at);
        if (fromDay && d < fromDay) return false;
        if (toDay && d > toDay) return false;
        return true;
      })
      .map((s) => ({
        id: s.id,
        customer_id: s.customer_id ?? null,
        customer_name: s.customer_name ?? null,
        payment_method: s.payment_method ?? "cash",
        created_at: s.created_at,
      }));
    const wanted = new Set(sales.map((s) => s.id));
    lines = cachedItems.filter((l) => wanted.has(l.sale_id));
  }

  const saleById = new Map(sales.map((s) => [s.id, s]));
  const out: VirtualTok[] = [];

  // Token numbering per day continues after that day's real tokens.
  type Tok = { day: string; seq?: number };
  const dayCursor = new Map<string, number>();
  const dayOrder: string[] = [];

  for (const line of lines) {
    if (!isService(line.name)) continue;
    const sale = saleById.get(line.sale_id);
    if (!sale) continue;
    const day = localDay(sale.created_at);
    if (!dayCursor.has(day)) { dayCursor.set(day, 0); dayOrder.push(day); }
    dayCursor.set(day, (dayCursor.get(day) ?? 0) + 1);
    out.push({
      id: `virtual-${line.sale_id}-${line.name}-${dayCursor.get(day)}`,
      sale_id: line.sale_id,
      token_no: "",
      day,
      seq: 0,
      customer_id: sale.customer_id ?? null,
      customer_name: sale.customer_name ?? null,
      customer_phone: null,
      service: line.name,
      amount: Number(line.line_total) || 0,
      quantity: Number(line.quantity) || 1,
      payment_method: sale.payment_method ?? "cash",
      created_at: sale.created_at,
      item_id: line.item_id ?? null,
      virtual: true,
    });
  }

  // Number virtual tokens after the real ones of the same day (best effort).
  await numberAgainstRealTokens(out, dayOrder);

  return out.sort((a, b) => (a.created_at < b.created_at ? 1 : -1));
}

/** Fill token_no/seq so virtual tokens never collide with real ones. */
async function numberAgainstRealTokens(virtuals: VirtualTok[], days: string[]) {
  if (!virtuals.length) return;
  const maxes = new Map<string, number>();
  if (typeof navigator === "undefined" || navigator.onLine) {
    try {
      for (const day of [...new Set(days)]) {
        const { data } = await supabase.from("tokens").select("day,seq").eq("day", day).order("seq", { ascending: false }).limit(1);
        const m = Number((data as any)?.[0]?.seq) || 0;
        maxes.set(day, m);
      }
    } catch { /* offline: cached tokens below */ }
  }
  if (!maxes.size) {
    const cached = ((await cacheGet("tokens")) ?? []) as { day: string; seq: number }[];
    for (const day of [...new Set(days)]) {
      maxes.set(day, cached.reduce((a, t) => (t.day === day ? Math.max(a, Number(t.seq) || 0) : a), 0));
    }
  }
  for (const v of virtuals) {
    const next = (maxes.get(v.day) ?? 0) + 1;
    maxes.set(v.day, next);
    v.seq = next;
    v.token_no = String(next);
  }
}

/** True when a token row is the virtual kind (loaded by loadVirtualTokens). */
export const isVirtualTok = (t: { virtual?: boolean }) => (t as { virtual?: boolean }).virtual === true;

/**
 * Sales whose money is fully carried by their virtual-token lines. Legacy
 * service bills are shown as tokens, so they must not also count as sales —
 * that double-counted every legacy day.
 *
 * Any bill that contains a legacy service line is deduplicated, not just bills
 * made only of service lines: its token part is already counted in the token
 * totals, so keeping the whole bill as a "sale" too counted the same rupee
 * twice. The bill's non-service remainder (if any) is kept as a discounted
 * sale so that money is never lost.
 */
export function salesFullyCoveredByTokens<T extends { id: string; total?: number | null }>(
  sales: T[],
  virtuals: { sale_id: string; amount: number }[],
): T[] {
  if (!virtuals.length) return sales;
  const coveredBy = new Map<string, number>();
  for (const v of virtuals) {
    coveredBy.set(v.sale_id, (coveredBy.get(v.sale_id) ?? 0) + (Number(v.amount) || 0));
  }
  return sales.flatMap((s) => {
    const covered = coveredBy.get(s.id);
    if (covered == null) return [s];
    const billTotal = Number(s.total) || 0;
    const remainder = billTotal - covered;
    // Pure service bills vanish — the token side already carries every rupee
    // of them. A discounted pure bill (token lines above the paid total) also
    // vanishes: keeping it would count the bill twice, while dropping it
    // misses only the discount. Compared in whole paise so floating point
    // (100.01 - 100 = 0.01000…1) can't keep a 1-paisa ghost sale alive.
    if (Math.round(remainder * 100) <= 1) return [];
    // Mixed bill: keep only the non-service part as the sale record. Its
    // subtotal is the bill's gross minus the service lines and it carries the
    // bill's own discount, so the record stays internally consistent
    // (subtotal − discount = total) and token + remainder = money paid.
    const discount = Math.max(0, Number((s as any).discount) || 0);
    const subtotal = Math.round((billTotal + discount - covered) * 100) / 100;
    const part = {
      ...(s as any),
      subtotal,
      discount,
      total: Math.round(remainder * 100) / 100,
    };
    return [part as T];
  });
}
