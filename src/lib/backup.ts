// Backup helpers: bundle local data and restore it.
export interface BackupPayload {
  version: number;
  exported_at: string;
  data: Record<string, unknown[]>;
}

export function makeBackup(data: Record<string, unknown[]>): BackupPayload {
  return { version: 1, exported_at: new Date().toISOString(), data };
}

export function validateBackup(payload: unknown): payload is BackupPayload {
  if (typeof payload !== "object" || payload === null) return false;
  const candidate = payload as Partial<BackupPayload>;
  return candidate.version === 1 && typeof candidate.data === "object" && candidate.data !== null;
}
