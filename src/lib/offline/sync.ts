import { supabase } from "@/integrations/supabase/client";
import { outboxAll, outboxDelete, outboxUpdate, outboxAdd, outboxCount, cachePut, cacheGet, cacheDeleteRows } from "./db";

type Listener = (state: SyncState) => void;
export type SyncState = { online: boolean; pending: number; syncing: boolean; lastError?: string };

const listeners = new Set<Listener>();
let state: SyncState = {
  online: typeof navigator !== "undefined" ? navigator.onLine : true,
  pending: 0,
  syncing: false,
};

function set(patch: Partial<SyncState>) {
  state = { ...state, ...patch };
  for (const l of listeners) l(state);
}

export function getSyncState() { return state; }
export function subscribeSync(l: Listener) { listeners.add(l); l(state); return () => listeners.delete(l); }

export async function refreshPending() {
  set({ pending: await outboxCount() });
}

/**
 * If the database says it has no such column, drop that field and try again, so
 * a sale, a purchase or a day close is never lost just because an optional
 * column has not been added to the database yet. Handles both message shapes:
 * PostgREST's "Could not find the 'x' column" and Postgres' own
 * "column <table>.<x> does not exist" (error code 42703).
 * Returns null when there is nothing (more) to drop.
 */
export function stripUnknownColumn(payload: any, message: string): any | null {
  const text = message || "";
  const col =
    /Could not find the '([^']+)' column/i.exec(text)?.[1] ??
    /column\s+(?:"?[\w]+"?\.)?"?([\w]+)"?\s+does not exist/i.exec(text)?.[1];
  if (!col) return null;
  const drop = (o: any) =>
    o && typeof o === "object" && !Array.isArray(o) && col in o
      ? Object.fromEntries(Object.entries(o).filter(([k]) => k !== col))
      : o;
  const next = Array.isArray(payload) ? payload.map(drop) : drop(payload);
  return JSON.stringify(next) === JSON.stringify(payload) ? null : next;
}

/**
 * Two phones (or one phone offline) can pick the same token number for the same day. When the
 * database refuses the duplicate, take the next free number for that day and try again.
 */
async function renumberToken(p: any): Promise<any | null> {
  const row = Array.isArray(p) ? p[0] : p;
  if (!row?.day) return null;
  try {
    const { data, error } = await supabase.from("tokens").select("seq").eq("day", row.day).order("seq", { ascending: false }).limit(1);
    if (error) return null;
    const next = (Number((data as any)?.[0]?.seq) || 0) + 1;
    const fixed = { ...row, seq: next, token_no: String(next) };
    await cachePut("tokens", [fixed]);
    invalidateCache("tokens");
    return Array.isArray(p) ? [fixed, ...p.slice(1)] : fixed;
  } catch { return null; }
}

async function runOp(op: Awaited<ReturnType<typeof outboxAll>>[number]): Promise<{ ok: boolean; error?: string; payload?: any }> {
  try {
    if (op.kind === "rpc" && op.rpc) {
      const { error } = await supabase.rpc(op.rpc as any, op.args as any);
      if (error) return { ok: false, error: error.message };
      return { ok: true };
    }
    if (!op.table) return { ok: false, error: "no table" };
    const q = supabase.from(op.table as any);
    let finalPayload: any = op.payload;
    if (op.kind === "insert") {
      let payload = op.payload;
      let done = false;
      let lastError: string | undefined;
      for (let i = 0; i < 8 && !done; i++) {
        const { error } = await q.insert(payload);
        if (!error) { done = true; break; }
        lastError = error.message;
        if (op.table === "tokens" && ((error as any).code === "23505" || /duplicate key|unique constraint/i.test(error.message))) {
          const fixed = await renumberToken(payload);
          if (fixed) { payload = fixed; continue; }
        }
        const next = stripUnknownColumn(payload, error.message);
        if (!next) break;
        console.warn("[sync] dropping a field the database does not have:", error.message);
        payload = next;
      }
      if (!done) return { ok: false, error: lastError };
      finalPayload = payload;
    } else if (op.kind === "update") {
      let payload = op.payload;
      let done = false;
      let lastError: string | undefined;
      for (let i = 0; i < 8 && !done; i++) {
        let b: any = q.update(payload);
        for (const [k, v] of Object.entries(op.match ?? {})) b = b.eq(k, v);
        const { error } = await b;
        if (!error) { done = true; break; }
        lastError = error.message;
        const next = stripUnknownColumn(payload, error.message);
        if (!next) break;
        console.warn("[sync] dropping a field the database does not have:", error.message);
        payload = next;
      }
      if (!done) return { ok: false, error: lastError };
      finalPayload = payload;
    } else if (op.kind === "upsert") {
      // One statement that works whether or not the row is already there.
      // Guessing insert-vs-update is what loses writes: an update that matches
      // no row reports success, and an insert for an existing primary key is
      // rejected. An upsert on the conflict target is safe in both directions
      // and stays safe when a queued write is retried.
      let payload = op.payload;
      let done = false;
      let lastError: string | undefined;
      for (let i = 0; i < 8 && !done; i++) {
        const { error } = op.onConflict
          ? await q.upsert(payload, { onConflict: op.onConflict } as any)
          : await q.upsert(payload);
        if (!error) { done = true; break; }
        lastError = error.message;
        const next = stripUnknownColumn(payload, error.message);
        if (!next) break;
        console.warn("[sync] dropping a field the database does not have:", error.message);
        payload = next;
      }
      if (!done) return { ok: false, error: lastError };
      finalPayload = payload;
    } else if (op.kind === "delete") {
      let b: any = q.delete();
      for (const [k, v] of Object.entries(op.match ?? {})) b = b.eq(k, v);
      const { error } = await b;
      if (error) return { ok: false, error: error.message };
    }
    return { ok: true, payload: finalPayload };
  } catch (e: any) {
    return { ok: false, error: e?.message ?? String(e) };
  }
}

let flushing = false;
export async function flushOutbox(): Promise<void> {
  if (flushing) return;
  if (!navigator.onLine) return;
  flushing = true;
  set({ syncing: true, lastError: undefined });
  let sent = 0;
  try {
    const ops = (await outboxAll()).sort((a, b) => a.createdAt - b.createdAt);
    for (const op of ops) {
      const res = await runOp(op);
      if (res.ok) {
        await outboxDelete(op.id);
        sent++;
      } else {
        op.attempts += 1;
        op.lastError = res.error;
        await outboxUpdate(op);
        set({ lastError: res.error });
        if (op.attempts < 5) break; // stop chain; retry later
        else await outboxDelete(op.id); // drop poisoned op after retries
      }
    }
  } finally {
    flushing = false;
    await refreshPending();
    set({ syncing: false });
    // everything is on the server now: show every open screen the shared data
    if (sent > 0 && state.pending === 0) void refreshLive();
  }
}

/** Mirror a write into the local cache so offline reads see it immediately. */
async function mirrorLocal(op: Parameters<typeof outboxAdd>[0]) {
  if (!op.table) return;
  try {
    if (op.kind === "insert") {
      const rows = Array.isArray(op.payload) ? op.payload : [op.payload];
      await cachePut(op.table, rows);
    } else if (op.kind === "upsert") {
      // Like an update, but a row that is not cached yet is added instead of
      // dropped, so a re-closed day always shows up locally.
      const existing = await cacheGet(op.table);
      const matches = (r: any) => Object.entries(op.match ?? {}).every(([k, v]) => r?.[k] === v);
      const rows = (Array.isArray(op.payload) ? op.payload : [op.payload]).map((row: any) => {
        const hit = existing.find(matches);
        return hit ? { ...hit, ...row } : row;
      });
      await cachePut(op.table, [...rows, ...existing.filter((r: any) => !matches(r))]);
    } else if (op.kind === "update") {
      const existing = await cacheGet(op.table);
      const matched = existing.filter((r: any) =>
        Object.entries(op.match ?? {}).every(([k, v]) => r?.[k] === v),
      );
      await cachePut(op.table, matched.map((r: any) => ({ ...r, ...op.payload })));
    } else if (op.kind === "delete") {
      await cacheDeleteRows(op.table, op.match ?? {});
    }
  } catch { /* cache mirroring is best-effort */ }
  invalidateCache(op.table);
}

/**
 * While a write is waiting to sync, keep the stock numbers on this phone right:
 * a sold line takes quantity out, a stock movement (e.g. a returned sale) adds it back.
 * The server applies the real change when the write syncs, and its numbers then replace these.
 */
async function adjustLocalStock(op: Parameters<typeof outboxAdd>[0]) {
  if (op.kind !== "insert" || (op.table !== "sale_items" && op.table !== "stock_movements")) return;
  try {
    const rows = Array.isArray(op.payload) ? op.payload : [op.payload];
    const delta = new Map<string, number>();
    for (const r of rows) {
      if (!r?.item_id) continue;
      const d = op.table === "sale_items" ? -(Number(r.quantity) || 0) : (Number(r.change) || 0);
      if (d) delta.set(r.item_id, (delta.get(r.item_id) ?? 0) + d);
    }
    if (!delta.size) return;
    const inv = await cacheGet("inventory_items");
    const changed = inv
      .filter((i: any) => delta.has(i.id))
      .map((i: any) => ({ ...i, quantity: (Number(i.quantity) || 0) + delta.get(i.id)! }));
    await cachePut("inventory_items", changed);
    invalidateCache("inventory_items");
  } catch { /* best-effort */ }
}

// Queue order matters (a sale must reach the server before its items), so every queued write
// gets a strictly increasing timestamp, even when two are made in the same millisecond.
let lastStamp = 0;
const nextStamp = () => (lastStamp = Math.max(Date.now(), lastStamp + 1));

/** Try direct write; on failure/offline queue to outbox. Returns true if performed online. */
export async function writeOrQueue(op: Parameters<typeof outboxAdd>[0]): Promise<boolean> {
  if (navigator.onLine) {
    const res = await runOp({ ...op, id: "tmp", createdAt: Date.now(), attempts: 0 } as any);
    if (res.ok) { await mirrorLocal({ ...op, payload: res.payload ?? op.payload } as any); return true; }
  }
  await outboxAdd({ ...op, createdAt: nextStamp() } as any);
  await mirrorLocal(op);
  await adjustLocalStock(op);
  await refreshPending();
  return false;
}

/**
 * Update exactly one row and return what the server actually stored. Unlike
 * writeOrQueue(), a missing row or a rejected write is never reported as a
 * successful change. This is used by money actions such as purchase payments.
 */
export async function updateOneOrQueue<T = any>(
  table: string,
  id: string,
  patch: Record<string, any>,
): Promise<{ ok: boolean; queued: boolean; row?: T; error?: string }> {
  if (navigator.onLine) {
    let payload = patch;
    // Same graceful degradation as runOp(): if the row is missing an optional
    // column, drop that field and try again instead of failing the payment.
    for (let i = 0; i < 8; i++) {
      try {
        const { data, error } = await supabase.from(table as any).update(payload).eq("id", id).select("*").maybeSingle();
        if (!error) {
          if (!data) return { ok: false, queued: false, error: "The record no longer exists. Refresh and try again." };
          await mirrorLocal({ kind: "update", table, payload: data, match: { id } });
          return { ok: true, queued: false, row: data as T };
        }
        const next = stripUnknownColumn(payload, error.message);
        if (!next) return { ok: false, queued: false, error: error.message };
        console.warn("[sync] dropping a field the database does not have:", error.message);
        payload = next;
      } catch (e: any) {
        return { ok: false, queued: false, error: e?.message ?? String(e) };
      }
    }
  }
  await outboxAdd({ kind: "update", table, payload: patch, match: { id }, createdAt: nextStamp() } as any);
  await mirrorLocal({ kind: "update", table, payload: patch, match: { id } });
  await refreshPending();
  return { ok: false, queued: true };
}

/** Short-lived in-memory results + in-flight dedupe, keyed per read. */
const memo = new Map<string, { at: number; rows: any[] }>();
const inflight = new Map<string, Promise<any[]>>();
const MEMO_TTL = 20_000;

export function invalidateCache(table?: string) {
  if (!table) { memo.clear(); return; }
  for (const k of [...memo.keys()]) if (k === table || k.startsWith(table + "|")) memo.delete(k);
}

async function fetchFresh<T>(key: string, table: string, fetcher: () => Promise<{ data: T[] | null; error: any }>): Promise<T[]> {
  const running = inflight.get(key);
  if (running) return running as Promise<T[]>;
  const p = (async () => {
    try {
      const { data, error } = await Promise.race([
        fetcher(),
        new Promise<{ data: null; error: any }>((_, rej) => setTimeout(() => rej(new Error("timeout")), 6000)),
      ]);
      if (!error && data) {
        await cachePut(table, data as any[]);
        memo.set(key, { at: Date.now(), rows: data as any[] });
        return data as T[];
      }
    } catch { /* fall back to cache */ }
    return (await cacheGet(table)) as T[];
  })();
  inflight.set(key, p as Promise<any[]>);
  try { return await p; } finally { inflight.delete(key); }
}

/* ------------------------------------------------------------------ live refresh ---- */
// Screens that read with `onFresh` are re-read whenever the shared data changes (another phone
// sold something, this phone just synced, the internet came back...). Nothing is re-read while
// changes are still waiting to be sent, so the person's own unsynced work never flickers away.
type LiveEntry = {
  table: string; key: string;
  fetcher: () => Promise<{ data: any[] | null; error: any }>;
  onFresh: (rows: any[]) => void;
  at: number;
};
const live = new Map<string, LiveEntry>();
const LIVE_MAX_AGE = 10 * 60_000;
// data that changes together (sold lines and stock move with sales, customers with tokens)
const RELATED: Record<string, string[]> = { sales: ["sale_items", "inventory_items"], tokens: ["customers"] };

export async function refreshLive(tables?: string[]) {
  if (typeof navigator === "undefined" || !navigator.onLine || flushing || state.pending > 0) return;
  const want = tables ? new Set(tables.flatMap((t) => [t, ...(RELATED[t] ?? [])])) : null;
  const now = Date.now();
  for (const [k, e] of live) {
    if (now - e.at > LIVE_MAX_AGE) { live.delete(k); continue; }
    if (want && !want.has(e.table)) continue;
    fetchFresh(e.key, e.table, e.fetcher).then(e.onFresh).catch(() => {});
  }
}

/**
 * Cache-through read.
 * - Serves a fresh in-memory result instantly (no network) within the TTL.
 * - With `onFresh`, returns cached rows immediately and revalidates in the background.
 * - Offline, always reads the local IndexedDB cache.
 */
export async function readCached<T = any>(
  table: string,
  fetcher: () => Promise<{ data: T[] | null; error: any }>,
  onFresh?: (rows: T[]) => void,
  key = table,
): Promise<T[]> {
  if (onFresh) live.set(key, { table, key, fetcher: fetcher as any, onFresh: onFresh as any, at: Date.now() });
  const hit = memo.get(key);
  if (hit && Date.now() - hit.at < MEMO_TTL) {
    if (navigator.onLine && onFresh) fetchFresh<T>(key, table, fetcher).then(onFresh).catch(() => {});
    return hit.rows as T[];
  }
  if (!navigator.onLine) return (await cacheGet(table)) as T[];
  if (onFresh) {
    const cached = (await cacheGet(table)) as T[];
    if (cached.length) {
      fetchFresh<T>(key, table, fetcher).then(onFresh).catch(() => {});
      return cached;
    }
  }
  return fetchFresh<T>(key, table, fetcher);
}

let installed = false;
export function installSyncEngine() {
  if (installed || typeof window === "undefined") return;
  installed = true;

  let timer: ReturnType<typeof setTimeout> | undefined;
  const changed = new Set<string>();
  const queueRefresh = (table?: string) => {
    if (table) changed.add(table);
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => {
      const t = [...changed];
      changed.clear();
      void refreshLive(t.length ? t : undefined);
    }, 600);
  };

  const on = () => { set({ online: true }); void flushOutbox().then(() => refreshLive()); };
  const off = () => set({ online: false });
  window.addEventListener("online", on);
  window.addEventListener("offline", off);
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible" && navigator.onLine) void flushOutbox().then(() => refreshLive());
  });
  refreshPending();
  if (navigator.onLine) flushOutbox();
  setInterval(() => { if (navigator.onLine) flushOutbox(); }, 30000);
  // safety net for tables that do not push live changes
  setInterval(() => { if (navigator.onLine && document.visibilityState === "visible") void refreshLive(); }, 45000);

  // instant updates from other phones (works for the tables the database publishes)
  try {
    supabase
      .channel("cds-live-sync")
      .on("postgres_changes", { event: "*", schema: "public" }, (p: any) => queueRefresh(p?.table))
      .subscribe();
  } catch { /* realtime is optional */ }
}