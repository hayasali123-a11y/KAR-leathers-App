// IndexedDB mirror of the factory tables. Writes go here first, then to
// Supabase; the sync queue keeps the order and retries failed writes.
import { openDB, type DBSchema, type IDBPDatabase } from "idb";

interface KarDB extends DBSchema {
  moves: { key: string; value: { id: string; table: string; payload: unknown; queued_at: number; synced: boolean } };
  cache: { key: string; value: { table: string; data: unknown; updated_at: string } };
}

let promise: Promise<IDBPDatabase<KarDB>> | null = null;

function db(): Promise<IDBPDatabase<KarDB>> {
  if (typeof indexedDB === "undefined") {
    throw new Error("IndexedDB is not available");
  }
  if (!promise) promise = openDB<KarDB>("kar-factory", 1, { upgrade(database) { database.createObjectStore("moves"); database.createObjectStore("cache"); } });
  return promise;
}

export async function queueWrite(id: string, table: string, payload: unknown): Promise<void> {
  const database = await db();
  await database.add("moves", { id, table, payload, queued_at: Date.now(), synced: false });
}

export async function queuedWrites(): Promise<{ id: string; table: string; payload: unknown; synced: boolean }[]> {
  const database = await db();
  return database.getAllFromIndex("moves", "synced");
}

export async function markSynced(id: string): Promise<void> {
  const database = await db();
  await database.delete("moves", id);
}

export async function putCache(table: string, data: unknown, updatedAt: string): Promise<void> {
  const database = await db();
  await database.put("cache", { table, data, updated_at: updatedAt });
}

export async function readCache(table: string): Promise<unknown | undefined> {
  const database = await db();
  const record = await database.get("cache", table);
  return record?.data;
}
