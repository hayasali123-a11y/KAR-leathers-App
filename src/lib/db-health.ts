// DB health: the quick checks the app shows on the dashboard.
export interface DbHealth {
  ok: boolean;
  latencyMs: number;
  checkedAt: string;
}

export function checkHealth(latencyMs: number, now = new Date().toISOString()): DbHealth {
  return { ok: latencyMs < 1500, latencyMs, checkedAt: now };
}
