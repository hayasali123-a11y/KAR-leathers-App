import { useEffect, useState } from "react";
import { getSyncState, subscribeSync, installSyncEngine, flushOutbox, type SyncState } from "./sync";

export function useSyncStatus(): SyncState & { flush: () => Promise<void> } {
  const [s, setS] = useState<SyncState>(getSyncState());
  useEffect(() => {
    installSyncEngine();
    const unsub = subscribeSync(setS);
    return () => { unsub(); };
  }, []);
  return { ...s, flush: flushOutbox };
}
