/**
 * Local-first data store for KAR Factory Suite.
 * Reads and writes go to IndexedDB first (works offline), then sync to Lovable Cloud
 * (Supabase). Failed writes wait in an outbox and flush when the connection returns.
 * Only authenticated users reach this provider; the database enforces org RLS.
 */
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { LEDGER_2026_IMPORT_KEY, RECEIPT_DATE_FIX_KEY, ledger2026Patch, receiptDateFixPatch } from "./ledger2026";
import { setRoundingDp } from "./codes";
import { KAR_ORG_ID, TABLES, type Receipt, type Row, type TableName } from "./types";
import { buildSeed } from "./seed";
import { localAll, localClear, localDelete, localPut, localReplace, outboxAdd, outboxAll, outboxDelete, outboxUpdate, type OutboxOp } from "./local-db";

export type SyncState = {
  online: boolean;
  signedIn: boolean;
  pending: number;
  syncing: boolean;
  serverOk: boolean;
  loaded: boolean;
  lastError?: string;
  lastSyncedAt?: number;
};

type RowsMap = Record<string, Row[]>;

type StoreCtx = {
  ready: boolean;
  rows: RowsMap;
  sync: SyncState;
  upsert: (table: TableName, patch: Partial<Row> & { id?: string }) => Promise<Row>;
  upsertMany: (table: TableName, rows: Partial<Row>[]) => Promise<Row[]>;
  remove: (table: TableName, id: string) => Promise<void>;
  removeMany: (table: TableName, ids: string[]) => Promise<void>;
  refresh: () => Promise<void>;
  clearTables: (tables: TableName[]) => Promise<void>;
  /** Load the Sep–Dec 2026 receipts and Sep 2026 opening stock from the ledger sheets. */
  importLedgerSheets: () => Promise<{ receipts: number; opening: number }>;
  /** Fix receipt dates stored as DD-MM-YYYY / MM-DD-YYYY or with day and month swapped. */
  repairReceiptDates: () => Promise<{ fixed: number; removed: number }>;
};

const Ctx = createContext<StoreCtx | null>(null);

const nowIso = () => new Date().toISOString();
export const newId = () =>
  typeof crypto !== "undefined" && crypto.randomUUID ? crypto.randomUUID() : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
export const pairId = (...parts: (string | number)[]) => parts.map(String).join("|");

function emptyRows(): RowsMap {
  const out: RowsMap = {};
  for (const t of TABLES) out[t] = [];
  return out;
}

function withTimeout<T>(p: PromiseLike<T>, ms: number): Promise<T> {
  return Promise.race([
    Promise.resolve(p),
    new Promise<T>((_, rej) => setTimeout(() => rej(new Error("Network timeout")), ms)),
  ]);
}

function sanitize(table: TableName, row: Row): Row {
  const out = {} as Row;
  for (const [k, v] of Object.entries(row)) {
    if (v === undefined) continue;
    if (typeof v === "number" && !isFinite(v)) out[k] = null as any;
    else out[k] = v;
  }
  out.org_id = KAR_ORG_ID;
  return out;
}

function client() {
  return supabase as any;
}

/** Cloud sync needs a signed-in account (row-level security). Sign-in is skipped for now. */
async function hasSession(): Promise<boolean> {
  try {
    const { data } = await supabase.auth.getSession();
    return !!data.session?.user;
  } catch {
    return false;
  }
}

async function fetchTable(table: TableName): Promise<Row[]> {
  const all: Row[] = [];
  for (let from = 0; from < 200000; from += 1000) {
    const res: any = await withTimeout(client().from(table).select("*").order("id").range(from, from + 999), 9000);
    if (res?.error) throw new Error(res.error.message || "fetch failed");
    const chunk = (res?.data ?? []) as Row[];
    all.push(...chunk);
    if (chunk.length < 1000) break;
  }
  return all;
}

async function pushRows(table: TableName, rows: Row[]): Promise<void> {
  for (let i = 0; i < rows.length; i += 400) {
    const chunk = rows.slice(i, i + 400).map((r) => sanitize(table, r));
    const res: any = await withTimeout(client().from(table).upsert(chunk, { onConflict: "id" }), 9000);
    if (res?.error) throw new Error(res.error.message || "save failed");
  }
}

async function deleteRow(table: TableName, id: string): Promise<void> {
  const res: any = await withTimeout(client().from(table).delete().eq("id", id), 9000);
  if (res?.error) throw new Error(res.error.message || "delete failed");
}

function normalizeRows(raw: RowsMap): RowsMap {
  const out = emptyRows();
  for (const t of TABLES) if (Array.isArray(raw[t])) out[t] = raw[t];
  return out;
}

export function KarStoreProvider({ children }: { children: ReactNode }) {
  const [rows, setRows] = useState<RowsMap>(() => emptyRows());
  const [sync, setSync] = useState<SyncState>({
    online: typeof navigator !== "undefined" ? navigator.onLine : true,
    signedIn: false,
    pending: 0,
    syncing: false,
    serverOk: true,
    loaded: false,
  });
  const rowsRef = useRef<RowsMap>(rows);
  const startedRef = useRef(false);
  const flushingRef = useRef(false);
  const lastSyncRef = useRef(0);

  const apply = useCallback((next: RowsMap) => {
    // Chemical kg rounding option lives on the settings row (id "app"); default 2 decimals.
    const app = (next.settings ?? []).find((r) => r.id === "app");
    setRoundingDp(app?.round_dp ?? 2);
    rowsRef.current = next;
    setRows(next);
  }, []);

  const updateSync = useCallback((patch: Partial<SyncState>) => setSync((s) => ({ ...s, ...patch })), []);

  const enqueue = useCallback(
    async (op: Omit<OutboxOp, "id" | "ts" | "attempts">) => {
      await outboxAdd(op);
      const all = await outboxAll();
      updateSync({ pending: all.length, lastError: all[all.length - 1]?.lastError });
    },
    [updateSync],
  );

  const runOp = useCallback(async (op: OutboxOp): Promise<{ ok: boolean; error?: string }> => {
    try {
      if (op.kind === "upsert") await pushRows(op.table as TableName, op.rows ?? []);
      else if (op.kind === "delete" && op.rowId) await deleteRow(op.table as TableName, op.rowId);
      return { ok: true };
    } catch (e: any) {
      return { ok: false, error: e?.message ?? String(e) };
    }
  }, []);

  const flushOutbox = useCallback(async (): Promise<number> => {
    if (typeof navigator !== "undefined" && !navigator.onLine) return (await outboxAll()).length;
    if (flushingRef.current) return (await outboxAll()).length;
    if (!(await hasSession())) return (await outboxAll()).length;
    flushingRef.current = true;
    updateSync({ syncing: true });
    let remaining = await outboxAll();
    try {
      const ops = [...remaining].sort((a, b) => a.ts - b.ts);
      for (const op of ops) {
        const res = await runOp(op);
        if (res.ok) await outboxDelete(op.id);
        else {
          op.attempts = (op.attempts ?? 0) + 1;
          op.lastError = res.error;
          await outboxUpdate(op);
          updateSync({ lastError: res.error });
          break; // retry the rest later, in order
        }
      }
      remaining = await outboxAll();
    } finally {
      flushingRef.current = false;
      updateSync({ syncing: false, pending: remaining.length, lastError: remaining[0]?.lastError });
    }
    return remaining.length;
  }, [runOp, updateSync]);

  /** Pull every table from the server. Server rows win; empty server tables receive this device's rows. */
  const syncFromServer = useCallback(
    async (local: RowsMap) => {
      if (typeof navigator !== "undefined" && !navigator.onLine) return;
      // No signed-in account: keep everything on this device and send no failing requests.
      if (!(await hasSession())) {
        updateSync({ signedIn: false, serverOk: true, lastSyncedAt: Date.now() });
        return;
      }
      updateSync({ signedIn: true });
      // send queued writes first so the pull sees them
      await flushOutbox();
      const pendingOps = await outboxAll();
      const pendingTables = new Set(pendingOps.map((o) => o.table));
      const results = await Promise.all(
        TABLES.map(async (t) => {
          try {
            return { t, ok: true as const, data: await fetchTable(t) };
          } catch (e: any) {
            return { t, ok: false as const, error: e?.message ?? String(e) };
          }
        }),
      );
      const next: RowsMap = { ...local };
      const toPush: { t: TableName; rows: Row[] }[] = [];
      let serverOk = true;
      let firstError: string | undefined;
      for (const r of results) {
        if (!r.ok) {
          serverOk = false;
          firstError ??= r.error;
          continue;
        }
        if (pendingTables.has(r.t)) continue; // keep local rows that are still waiting to sync
        if (r.data.length > 0) {
          next[r.t] = r.data;
          await localReplace(r.t, r.data);
        } else if ((local[r.t] ?? []).length > 0) {
          toPush.push({ t: r.t, rows: local[r.t] });
        }
      }
      apply(next);
      for (const p of toPush) {
        try {
          await pushRows(p.t, p.rows);
        } catch (e: any) {
          serverOk = false;
          firstError ??= e?.message ?? String(e);
          await enqueue({ kind: "upsert", table: p.t, rows: p.rows });
        }
      }
      lastSyncRef.current = Date.now();
      updateSync({ serverOk, lastError: firstError ?? undefined, lastSyncedAt: Date.now(), loading: false } as any);
    },
    [apply, enqueue, flushOutbox, updateSync],
  );

  // ---- start: local cache first, seed masters if needed, then server sync
  useEffect(() => {
    if (startedRef.current) return;
    startedRef.current = true;
    (async () => {
      const cached = normalizeRows(await localAll());
      let seeded = false;
      if (!cached.settings.some((r) => r.id === "app")) {
        const seed = buildSeed();
        for (const [t, list] of Object.entries(seed)) {
          if (!list || !list.length) continue;
          const merged = [...(cached[t] ?? [])];
          for (const r of list) if (!merged.some((x) => x.id === r.id)) merged.push(r as Row);
          cached[t] = merged;
          await localPut(t, list as Row[]);
        }
        seeded = true;
      }
      apply(cached);
      const pending = (await outboxAll()).length;
      const signedIn = await hasSession();
      updateSync({ pending, loaded: true, signedIn });
      if (signedIn && (typeof navigator === "undefined" || navigator.onLine)) {
        try {
          await syncFromServer(cached);
        } catch (e: any) {
          updateSync({ serverOk: false, lastError: e?.message ?? String(e), syncing: false });
        }
      }
      void seeded;
    })();
  }, [apply, syncFromServer, updateSync]);

  // ---- online / offline events, periodic retry, focus refresh
  useEffect(() => {
    if (typeof window === "undefined") return;
    const onOnline = () => {
      updateSync({ online: true });
      void (async () => {
        await flushOutbox();
        await syncFromServer(rowsRef.current);
      })();
    };
    const onOffline = () => updateSync({ online: false });
    const onFocus = () => {
      if (!navigator.onLine) return;
      void (async () => {
        const left = await flushOutbox();
        if (left === 0 && Date.now() - lastSyncRef.current > 60_000) await syncFromServer(rowsRef.current);
      })();
    };
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    window.addEventListener("focus", onFocus);
    const timer = window.setInterval(() => {
      if (navigator.onLine) void flushOutbox();
    }, 30000);
    return () => {
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
      window.removeEventListener("focus", onFocus);
      window.clearInterval(timer);
    };
  }, [flushOutbox, syncFromServer, updateSync]);

  const persistAndPush = useCallback(
    async (table: TableName, full: Row[]) => {
      await localPut(table, full);
      if (!(await hasSession())) return;
      if (typeof navigator === "undefined" || navigator.onLine) {
        try {
          await pushRows(table, full);
          return;
        } catch (e: any) {
          updateSync({ lastError: e?.message ?? String(e), serverOk: false });
        }
      }
      await enqueue({ kind: "upsert", table, rows: full });
    },
    [enqueue, updateSync],
  );

  const upsert = useCallback(
    async (table: TableName, patch: Partial<Row> & { id?: string }): Promise<Row> => {
      const prev = rowsRef.current;
      const list = prev[table] ?? [];
      const id = patch.id ?? newId();
      const existing = list.find((r) => r.id === id);
      const t = nowIso();
      const row: Row = sanitize(table, {
        ...(existing ?? {}),
        ...patch,
        id,
        created_at: existing?.created_at ?? t,
        updated_at: t,
      } as Row);
      const others = existing ? list.map((r) => (r.id === id ? row : r)) : [...list, row];
      apply({ ...prev, [table]: others });
      await persistAndPush(table, [row]);
      return row;
    },
    [apply, persistAndPush],
  );

  const upsertMany = useCallback(
    async (table: TableName, patches: Partial<Row>[]): Promise<Row[]> => {
      if (!patches.length) return [];
      const prev = rowsRef.current;
      const list = prev[table] ?? [];
      const byId = new Map(list.map((r) => [r.id, r]));
      const t = nowIso();
      const full: Row[] = patches.map((p) => {
        const id = p.id ?? newId();
        const existing = byId.get(id);
        const row = sanitize(table, {
          ...(existing ?? {}),
          ...p,
          id,
          created_at: existing?.created_at ?? t,
          updated_at: t,
        } as Row);
        byId.set(id, row);
        return row;
      });
      apply({ ...prev, [table]: [...byId.values()] });
      await persistAndPush(table, full);
      return full;
    },
    [apply, persistAndPush],
  );

  const importLedgerSheets = useCallback(async () => {
    const patch = ledger2026Patch(rowsRef.current);
    await upsertMany("chemicals", patch.chemicals);
    await upsertMany("suppliers", patch.suppliers);
    await upsertMany("supplier_map", patch.supplier_map);
    await upsertMany("opening_stock", patch.opening_stock);
    await upsertMany("receipts", patch.receipts);
    try {
      localStorage.setItem(LEDGER_2026_IMPORT_KEY, new Date().toISOString());
    } catch {
      /* storage is best effort */
    }
    return { receipts: patch.receipts.length, opening: patch.opening_stock.length };
  }, [upsertMany]);

  const removeMany = useCallback(
    async (table: TableName, ids: string[]) => {
      if (!ids.length) return;
      const prev = rowsRef.current;
      const idSet = new Set(ids);
      apply({ ...prev, [table]: (prev[table] ?? []).filter((r) => !idSet.has(r.id)) });
      await Promise.all(ids.map((id) => localDelete(table, id)));
      if (!(await hasSession())) return;
      if (typeof navigator === "undefined" || navigator.onLine) {
        for (const id of ids) {
          try {
            await deleteRow(table, id);
          } catch (e: any) {
            updateSync({ lastError: e?.message ?? String(e), serverOk: false });
            await enqueue({ kind: "delete", table, rowId: id });
          }
        }
      } else {
        for (const id of ids) await enqueue({ kind: "delete", table, rowId: id });
      }
    },
    [apply, enqueue, updateSync],
  );

  const remove = useCallback((table: TableName, id: string) => removeMany(table, [id]), [removeMany]);

  const repairReceiptDates = useCallback(async () => {
    const list = (rowsRef.current.receipts ?? []) as Receipt[];
    const patch = receiptDateFixPatch(list);
    if (patch.updates.length) await upsertMany("receipts", patch.updates);
    if (patch.removeIds.length) await removeMany("receipts", patch.removeIds);
    return { fixed: patch.updates.length, removed: patch.removeIds.length };
  }, [upsertMany, removeMany]);

  // One-time load of the sheet data, then one-time receipt date correction.
  const bootFixRef = useRef(false);
  useEffect(() => {
    if (!sync.loaded || bootFixRef.current) return;
    bootFixRef.current = true;
    let imported = false;
    let datesFixed = false;
    try {
      imported = !!localStorage.getItem(LEDGER_2026_IMPORT_KEY);
      datesFixed = !!localStorage.getItem(RECEIPT_DATE_FIX_KEY);
    } catch {
      return;
    }
    void (async () => {
      if (!imported) {
        const { receipts, opening } = await importLedgerSheets();
        if (receipts || opening) toast.success(`Loaded ${receipts} stock receipts and ${opening} opening balances from the Sep–Dec 2026 sheets`);
      }
      if (!datesFixed) {
        const res = await repairReceiptDates();
        try {
          localStorage.setItem(RECEIPT_DATE_FIX_KEY, new Date().toISOString());
        } catch {
          /* storage is best effort */
        }
        if (res.fixed || res.removed) toast.success(`Corrected ${res.fixed} receipt date(s)${res.removed ? ` and removed ${res.removed} duplicate(s)` : ""}`);
      }
    })();
  }, [sync.loaded, importLedgerSheets, repairReceiptDates]);

  const clearTables = useCallback(
    async (tables: TableName[]) => {
      for (const table of tables) {
        const ids = (rowsRef.current[table] ?? []).map((r) => r.id);
        if (ids.length) await removeMany(table, ids);
        else await localClear(table);
      }
    },
    [removeMany],
  );

  const refresh = useCallback(async () => {
    if (typeof navigator !== "undefined" && !navigator.onLine) return;
    updateSync({ syncing: true });
    try {
      await syncFromServer(rowsRef.current);
    } catch (e: any) {
      updateSync({ serverOk: false, lastError: e?.message ?? String(e) });
    } finally {
      updateSync({ syncing: false });
    }
  }, [syncFromServer, updateSync]);

  const value = useMemo<StoreCtx>(
    () => ({ ready: sync.loaded, rows, sync, upsert, upsertMany, remove, removeMany, refresh, clearTables, importLedgerSheets, repairReceiptDates }),
    [sync.loaded, rows, sync, upsert, upsertMany, remove, removeMany, refresh, clearTables, importLedgerSheets, repairReceiptDates],
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useStore(): StoreCtx {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error("useStore must be used inside KarStoreProvider");
  return ctx;
}

/** Rows of one table (empty array when there is none yet). */
export function useTable<T = Row>(table: TableName): T[] {
  const { rows } = useStore();
  return (rows[table] ?? []) as T[];
}
