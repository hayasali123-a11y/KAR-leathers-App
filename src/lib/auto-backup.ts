// Automatic backups of the shop's data, kept on this phone.
//  - "Today's" backup is refreshed every half hour while the app is open, when the app is
//    closed / put in the background, when the internet returns, and after a day close.
//  - The last 30 days are kept (the final backup of each day).
//  - Works offline: if the server cannot be reached, the copy of the data stored on the phone is used.
//  - Any backup can be downloaded, shared (WhatsApp / Drive...) or restored.

import { openDB, type IDBPDatabase } from "idb";
import { supabase } from "@/integrations/supabase/client";
import { cacheGet } from "@/lib/offline/db";
import { BACKUP_TABLES, downloadFile, type BackupFile } from "@/lib/backup";
import { localDay } from "@/lib/format";

const DB_NAME = "cds-backups";
const STORE = "snapshots";
const KEEP_DAYS = 30;
const ON_KEY = "cds.autobackup.on";
const LOCAL_KEYS = ["cds.receipt.settings.v1", "cds.service.rates", "cds.stock.categories"];

export type SnapshotInfo = {
  day: string;
  created_at: string;
  bytes: number;
  counts: Record<string, number>;
  reason: string;
  source: "server" | "phone";
};
type Snapshot = SnapshotInfo & { file: BackupFile };

let dbp: Promise<IDBPDatabase> | null = null;
const db = () =>
  (dbp ??= openDB(DB_NAME, 1, { upgrade(d) { d.createObjectStore(STORE, { keyPath: "day" }); } }));

const listeners = new Set<() => void>();
export const onBackupsChanged = (fn: () => void) => { listeners.add(fn); return () => { listeners.delete(fn); }; };
const emit = () => listeners.forEach((f) => f());

export function autoBackupEnabled() {
  try { return localStorage.getItem(ON_KEY) !== "0"; } catch { return true; }
}
export function setAutoBackupEnabled(on: boolean) {
  try { localStorage.setItem(ON_KEY, on ? "1" : "0"); } catch { /* ignore */ }
  emit();
}

function localSettings(): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const k of LOCAL_KEYS) {
    try { const v = localStorage.getItem(k); if (v != null) out[k] = v; } catch { /* ignore */ }
  }
  return out;
}

/** Every table from the server when reachable, otherwise from the copy stored on this phone. */
async function collect(): Promise<{ file: BackupFile; source: "server" | "phone" }> {
  const tables: Record<string, any[]> = {};
  let fromServer = 0;
  for (const t of BACKUP_TABLES) {
    let rows: any[] | null = null;
    if (typeof navigator === "undefined" || navigator.onLine) {
      try {
        const res: any = await Promise.race([
          supabase.from(t as any).select("*"),
          new Promise((_, rej) => setTimeout(() => rej(new Error("timeout")), 8000)),
        ]);
        if (!res.error && res.data) { rows = res.data; fromServer++; }
      } catch { /* use the phone's copy */ }
    }
    tables[t] = rows ?? ((await cacheGet(t)) as any[]);
  }
  return {
    file: { app: "cds-chisty", version: 1, created_at: new Date().toISOString(), local: localSettings(), tables },
    source: fromServer === BACKUP_TABLES.length ? "server" : "phone",
  };
}

let running: Promise<SnapshotInfo | null> | null = null;

/** Take a backup now. Today's backup is replaced; older days are kept. */
export function runBackup(reason = "auto"): Promise<SnapshotInfo | null> {
  if (running) return running;
  running = (async () => {
    try {
      const { file, source } = await collect();
      const counts: Record<string, number> = {};
      for (const [t, rows] of Object.entries(file.tables)) counts[t] = rows.length;
      const day = localDay();
      const info: SnapshotInfo = {
        day, created_at: file.created_at, counts, reason, source,
        bytes: new Blob([JSON.stringify(file)]).size,
      };
      const d = await db();
      await d.put(STORE, { ...info, file } satisfies Snapshot);
      // keep the newest KEEP_DAYS days
      const all = (await d.getAllKeys(STORE)) as string[];
      for (const k of all.sort().slice(0, Math.max(0, all.length - KEEP_DAYS))) await d.delete(STORE, k);
      emit();
      return info;
    } catch (e) {
      console.warn("[backup] failed", e);
      return null;
    } finally {
      running = null;
    }
  })();
  return running;
}

export async function listSnapshots(): Promise<SnapshotInfo[]> {
  const d = await db();
  const all = (await d.getAll(STORE)) as Snapshot[];
  return all
    .map(({ file: _f, ...info }) => info)
    .sort((a, b) => (a.day < b.day ? 1 : -1));
}

export async function getSnapshot(day: string): Promise<Snapshot | undefined> {
  return (await db()).get(STORE, day);
}

const nameFor = (day: string) => `cds-backup-${day}.json`;

export async function downloadSnapshot(day: string) {
  const s = await getSnapshot(day);
  if (!s) throw new Error("Backup not found");
  downloadFile(nameFor(day), JSON.stringify(s.file, null, 2));
}

/** Share through the phone's share sheet (WhatsApp, Drive, email...). Falls back to a download. */
export async function shareSnapshot(day: string) {
  const s = await getSnapshot(day);
  if (!s) throw new Error("Backup not found");
  const file = new File([JSON.stringify(s.file)], nameFor(day), { type: "application/json" });
  const nav: any = navigator;
  if (nav.canShare?.({ files: [file] })) {
    await nav.share({ files: [file], title: `CDS CHISTY backup ${day}` });
    return "shared" as const;
  }
  downloadFile(nameFor(day), JSON.stringify(s.file, null, 2));
  return "downloaded" as const;
}

/** Put a backup's records back (existing records with the same id are overwritten; nothing is deleted). */
export async function restoreSnapshot(day: string) {
  const s = await getSnapshot(day);
  if (!s) throw new Error("Backup not found");
  const counts: Record<string, number> = {};
  for (const t of BACKUP_TABLES) {
    const rows = s.file.tables[t] ?? [];
    if (!rows.length) continue;
    const { error } = await supabase.from(t as any).upsert(rows as any, { onConflict: t === "day_closes" ? "day" : "id" });
    if (error) throw new Error(`${t}: ${error.message}`);
    counts[t] = rows.length;
  }
  for (const [k, v] of Object.entries(s.file.local ?? {})) {
    if (typeof v === "string") { try { localStorage.setItem(k, v); } catch { /* ignore */ } }
  }
  return counts;
}

/* -------------------------------------------------------------------- schedule ---- */
let started = false;
let lastRun = 0;

async function maybeBackup(reason: string, minGapMs: number) {
  if (!autoBackupEnabled()) return;
  if (Date.now() - lastRun < minGapMs) return;
  lastRun = Date.now();
  await runBackup(reason);
}

/** Called once when the app starts. */
export function startAutoBackup() {
  if (started || typeof window === "undefined") return;
  started = true;
  // shortly after opening (gives pending changes a moment to sync first), then every 30 minutes
  setTimeout(() => void maybeBackup("open", 0), 20_000);
  setInterval(() => void maybeBackup("timer", 29 * 60_000), 30 * 60_000);
  // when the app is closed or put in the background
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") void maybeBackup("leaving", 10 * 60_000);
  });
  // when the internet is back, capture the freshly synced data
  window.addEventListener("online", () => setTimeout(() => void maybeBackup("online", 10 * 60_000), 8_000));
}

/** Back up right away (used after closing the day). */
export function backupNow(reason: string) {
  lastRun = Date.now();
  return autoBackupEnabled() ? runBackup(reason) : Promise.resolve(null);
}