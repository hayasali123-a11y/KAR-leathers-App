// Sync the offline queue to Supabase when the network returns.
import { markSynced, pendingWrites } from "@/lib/offline/db";

export interface SyncResult {
  synced: number;
  failed: number;
}

export async function syncWrites(send: (table: string, payload: unknown) => Promise<unknown>): Promise<SyncResult> {
  const writes = await pendingWrites();
  let synced = 0;
  let failed = 0;

  for (const write of writes) {
    if (write.synced) continue;
    try {
      await send(write.table, write.payload);
      await markSynced(write.id);
      synced += 1;
    } catch {
      failed += 1;
    }
  }

  return { synced, failed };
}
