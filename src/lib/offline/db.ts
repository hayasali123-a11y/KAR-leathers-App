// IndexedDB for the offline queue and cached tables.
import { openDB, type DBSchema, type IDBPDatabase } from "idb";

interface OfflineDB extends DBSchema {
  queue: { key: string; value: { id: number; table: string; payload: unknown; created_at: string; synced: boolean } };
  cache: { key: string; value: { table: string; data: unknown; updated_at: string } };
}

let promise: Promise<IDBPDatabase<OfflineDB>> | null = null;

function db(): Promise<IDBPDatabase<OfflineDB>> {
  if (!promise) {
    promise = openDB<OfflineDB>("offline", 1, {
      upgrade(database) {
        database.createObjectStore("queue", { keyPath: "id", autoIncrement: true });
        database.createObjectStore("cache");
      },
    });
  }
  return promise;
}

export async function enqueueWrite(table: string, payload: unknown): Promise<void> {
  const database = await db();
  await database.add("queue", { table, payload, created_at: new Date().toISOString(), synced: false });
}

export async function pendingWrites(): Promise<Array<{ id: number; table: string; payload: unknown; synced: boolean }>> {
  const database = await db();
  return database.getAll("queue");
}

export async function markSynced(id: number): Promise<void> {
  const database = await db();
  await database.delete("queue", id);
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
