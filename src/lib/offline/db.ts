import { openDB, type IDBPDatabase } from "idb";

export type OutboxOp = {
  id: string;
  createdAt: number;
  attempts: number;
  lastError?: string;
  kind: "insert" | "update" | "upsert" | "delete" | "rpc";
  table?: string;
  payload?: any;
  match?: Record<string, any>;
  /** Conflict target for an upsert (a unique column, e.g. a table's primary key). */
  onConflict?: string;
  rpc?: string;
  args?: Record<string, any>;
};

export type CachedRow = { key: string; table: string; id: string; row: any; updatedAt: number };

const DB_NAME = "cds-chisty-offline";
const DB_VERSION = 1;

let _db: Promise<IDBPDatabase> | null = null;

export function db() {
  if (!_db) {
    _db = openDB(DB_NAME, DB_VERSION, {
      upgrade(d) {
        if (!d.objectStoreNames.contains("outbox")) {
          d.createObjectStore("outbox", { keyPath: "id" });
        }
        if (!d.objectStoreNames.contains("cache")) {
          const s = d.createObjectStore("cache", { keyPath: "key" });
          s.createIndex("by_table", "table");
        }
      },
    });
  }
  return _db;
}

export async function cachePut(table: string, rows: any[], idKey = "id") {
  if (!rows?.length) return;
  const d = await db();
  const tx = d.transaction("cache", "readwrite");
  for (const row of rows) {
    // rows without an id (day_closes) are keyed by their day
    const id = String(row[idKey] ?? row.day ?? "");
    if (!id) continue;
    tx.store.put({ key: `${table}:${id}`, table, id, row, updatedAt: Date.now() });
  }
  await tx.done;
}

export async function cacheGet(table: string): Promise<any[]> {
  const d = await db();
  const idx = d.transaction("cache").store.index("by_table");
  const rows: any[] = [];
  for await (const cur of idx.iterate(table)) rows.push((cur.value as CachedRow).row);
  return rows;
}

export async function cacheClear(table: string) {
  const d = await db();
  const idx = d.transaction("cache", "readwrite").store.index("by_table");
  for await (const cur of idx.iterate(table)) await cur.delete();
}

/** Removes cached rows of a table matching every key/value pair. */
export async function cacheDeleteRows(table: string, match: Record<string, any>) {
  const d = await db();
  const idx = d.transaction("cache", "readwrite").store.index("by_table");
  for await (const cur of idx.iterate(table)) {
    const row = (cur.value as CachedRow).row;
    if (Object.entries(match).every(([k, v]) => row?.[k] === v)) await cur.delete();
  }
}


export async function outboxAdd(op: Omit<OutboxOp, "id" | "createdAt" | "attempts">) {
  const d = await db();
  const full: OutboxOp = {
    id: crypto.randomUUID(),
    createdAt: Date.now(),
    attempts: 0,
    ...op,
  };
  await d.put("outbox", full);
  return full;
}

export async function outboxAll(): Promise<OutboxOp[]> {
  const d = await db();
  return (await d.getAll("outbox")) as OutboxOp[];
}

export async function outboxDelete(id: string) {
  const d = await db();
  await d.delete("outbox", id);
}

export async function outboxUpdate(op: OutboxOp) {
  const d = await db();
  await d.put("outbox", op);
}

export async function outboxCount(): Promise<number> {
  const d = await db();
  return d.count("outbox");
}

/** Wipes every locally cached row and any queued offline operations. */
export async function wipeLocal() {
  const d = await db();
  await d.clear("cache");
  await d.clear("outbox");
}