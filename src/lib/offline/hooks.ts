// React hooks over the offline queue.
import { useEffect, useState } from "react";

import { pendingWrites } from "@/lib/offline/db";

export function usePendingWrites(): number {
  const [count, setCount] = useState(0);

  useEffect(() => {
    let alive = true;
    const refresh = async () => {
      const writes = await pendingWrites();
      if (alive) setCount(writes.filter((write) => !write.synced).length);
    };

    refresh();
    window.addEventListener("online", refresh);
    return () => {
      alive = false;
      window.removeEventListener("online", refresh);
    };
  }, []);

  return count;
}
