/** IndexedDB storage for offline-first use: cached rows per table + a write outbox. */
import { openDB, type IDBPDatabase } from "idb";
import type { Row } from "./types";

export type OutboxOp = {
  id: string;
  ts: number;
  kind: "upsert" | "delete";
  table: string;
  rows?: Row[];
  rowId?: string;
  attempts: number;
  lastError?: string;
};

const DB_NAME = "kar-factory-suite";
const DB_VERSION = 1;

let _db: Promise<IDBPDatabase> | null = null;
function db(): Promise<IDBPDatabase> | null {
  if (typeof indexedDB === "undefined") return null;
  if (!_db) {
    try {
      _db = openDB(DB_NAME, DB_VERSION, {
        upgrade(d) {
          if (!d.objectStoreNames.contains("rows")) {
            const s = d.createObjectStore("rows", { keyPath: "key" });
            s.createIndex("by_table", "table");
          }
          if (!d.objectStoreNames.contains("outbox")) d.createObjectStore("outbox", { keyPath: "id" });
        },
      });
    } catch {
      _db = null;
    }
  }
  return _db;
}

const key = (table: string, id: string) => `${table}|${id}`;

export async function localAll(): Promise<Record<string, Row[]>> {
  const out: Record<string, Row[]> = {};
  try {
    const d = await db();
    if (!d) return out;
    for (const cur of await d.getAll("rows")) {
      const rec = cur as { key: string; table: string; row: Row };
      if (!rec?.table) continue;
      (out[rec.table] ??= []).push(rec.row);
    }
  } catch {
    /* storage is best effort */
  }
  return out;
}

export async function localPut(table: string, rows: Row[]): Promise<void> {
  if (!rows.length) return;
  try {
    const d = await db();
    if (!d) return;
    const tx = d.transaction("rows", "readwrite");
    for (const row of rows) tx.store.put({ key: key(table, String(row.id)), table, row });
    await tx.done;
  } catch {
    /* best effort */
  }
}

export async function localDelete(table: string, id: string): Promise<void> {
  try {
    const d = await db();
    if (!d) return;
    await d.delete("rows", key(table, id));
  } catch {
    /* best effort */
  }
}

export async function localReplace(table: string, rows: Row[]): Promise<void> {
  try {
    const d = await db();
    if (!d) return;
    const tx = d.transaction("rows", "readwrite");
    const idx = tx.store.index("by_table");
    for await (const cur of idx.iterate(table)) await cur.delete();
    for (const row of rows) tx.store.put({ key: key(table, String(row.id)), table, row });
    await tx.done;
  } catch {
    /* best effort */
  }
}

export async function localClear(table: string): Promise<void> {
  try {
    const d = await db();
    if (!d) return;
    const tx = d.transaction("rows", "readwrite");
    const idx = tx.store.index("by_table");
    for await (const cur of idx.iterate(table)) await cur.delete();
    await tx.done;
  } catch {
    /* best effort */
  }
}

export async function outboxAll(): Promise<OutboxOp[]> {
  try {
    const d = await db();
    if (!d) return [];
    return (await d.getAll("outbox")) as OutboxOp[];
  } catch {
    return [];
  }
}

export async function outboxAdd(op: Omit<OutboxOp, "id" | "ts" | "attempts"> & { id?: string; ts?: number }): Promise<OutboxOp> {
  const full: OutboxOp = {
    id: op.id ?? (typeof crypto !== "undefined" && crypto.randomUUID ? crypto.randomUUID() : `op-${Date.now()}-${Math.random().toString(36).slice(2)}`),
    ts: op.ts ?? Date.now() + (outboxSeq++ % 1000) / 1000,
    attempts: 0,
    ...op,
  };
  try {
    const d = await db();
    if (d) await d.put("outbox", full);
  } catch {
    /* best effort */
  }
  return full;
}
let outboxSeq = 0;

export async function outboxUpdate(op: OutboxOp): Promise<void> {
  try {
    const d = await db();
    if (d) await d.put("outbox", op);
  } catch {
    /* best effort */
  }
}

export async function outboxDelete(id: string): Promise<void> {
  try {
    const d = await db();
    if (d) await d.delete("outbox", id);
  } catch {
    /* best effort */
  }
}
