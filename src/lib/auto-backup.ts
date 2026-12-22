// AutoBackup: the settings that decide when an automatic backup runs.
export interface AutoBackupSettings {
  enabled: boolean;
  everyDays: number;
  lastBackupAt: string | null;
}

export const DEFAULT_AUTO_BACKUP: AutoBackupSettings = {
  enabled: true,
  everyDays: 7,
  lastBackupAt: null,
};

export function isDue(settings: AutoBackupSettings, today = new Date()): boolean {
  if (!settings.enabled) return false;
  if (!settings.lastBackupAt) return true;
  const elapsed = Math.floor((today.getTime() - new Date(settings.lastBackupAt).getTime()) / 86400000);
  return elapsed >= settings.everyDays;
}
