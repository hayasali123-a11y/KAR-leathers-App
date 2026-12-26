/**
 * Shared app settings.
 *
 * Rates, stock categories and receipt/invoice options are edited by the admin
 * but must apply on every device (including the staff phone). They are stored
 * in the `app_settings` table and mirrored into localStorage so every existing
 * synchronous getter keeps working — and keeps working offline.
 */
import { supabase } from "@/integrations/supabase/client";
import { loadLedgerCategoriesFromShared } from "@/lib/ledger-categories";

export const SETTING_KEYS = {
  receipt: "cds.receipt.settings.v1",
  rates: "cds.service.rates",
  categories: "cds.stock.categories",
  template: "cds.print.template.v1",
  permissions: "cds.staff.permissions.v1",
  dayClosePin: "cds.dayclose.pin.v1",
  ledgerCategories: "cds.ledger.categories",
  upiMatchRules: "cds.upi.match.rules",
} as const;

export const SHARED_KEYS = Object.values(SETTING_KEYS) as string[];

/** Fired after shared settings change so open screens can re-read them. */
export const SETTINGS_EVENT = "cds:settings";

export function notifySettingsChanged() {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new Event(SETTINGS_EVENT));
}

// Every hook and page asks for settings when it mounts — several times in the
// same second. One fetch serves them all (and a re-pull stays cheap for 10s).
let lastPull: { at: number; promise: Promise<boolean> } | null = null;

/** Pull the admin-configured settings down to this device. Safe offline. */
export async function pullSharedSettings(): Promise<boolean> {
  if (typeof window === "undefined") return false;
  if (lastPull && Date.now() - lastPull.at < 10_000) return lastPull.promise;
  const promise = doPullSharedSettings();
  lastPull = { at: Date.now(), promise };
  return promise;
}

async function doPullSharedSettings(): Promise<boolean> {
  try {
    const { data, error } = await supabase.from("app_settings").select("key,value");
    if (error || !data) return false;
    let changed = false;
    for (const row of data) {
      if (!SHARED_KEYS.includes(row.key)) continue;
      const next = JSON.stringify(row.value);
      if (row.key === SETTING_KEYS.ledgerCategories) {
        // Custom ledger categories go through their own loader (same key).
        loadLedgerCategoriesFromShared(row.value);
      }
      if (window.localStorage.getItem(row.key) !== next) {
        window.localStorage.setItem(row.key, next);
        changed = true;
      }
    }
    if (changed) notifySettingsChanged();
    return true;
  } catch {
    return false;
  }
}

/** Admin-only: publish a setting to every device (also caches locally). */
export async function pushSharedSetting(key: string, value: unknown) {
  try { window.localStorage.setItem(key, JSON.stringify(value)); } catch { /* ignore */ }
  notifySettingsChanged();
  const { error } = await supabase
    .from("app_settings")
    .upsert({ key, value: value as any, updated_at: new Date().toISOString() }, { onConflict: "key" });
  return !error;
}

/* ------------------------------- Day-close PIN ------------------------------ */

const PIN_KEY = SETTING_KEYS.dayClosePin;

/** The PIN is stored as a salted SHA-256 hash — never in plain text. */
export async function hashPin(pin: string): Promise<string> {
  const data = new TextEncoder().encode(`cds-dayclose:${pin}`);
  const buf = await crypto.subtle.digest("SHA-256", data);
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

/** Set the day-close PIN (admin only). Empty clears it — closing stays open. */
export async function setDayClosePin(pin: string) {
  if (!pin.trim()) return pushSharedSetting(PIN_KEY, null);
  return pushSharedSetting(PIN_KEY, await hashPin(pin.trim()));
}

/** True when a day-close PIN has been configured. */
export function dayClosePinEnabled(): boolean {
  if (typeof window === "undefined") return false;
  try { const v = window.localStorage.getItem(PIN_KEY); return !!v && v !== "null" && v !== '"null"'; } catch { return false; }
}

/** Check a typed PIN against the configured hash. */
export async function verifyDayClosePin(pin: string): Promise<boolean> {
  if (!dayClosePinEnabled()) return true;
  try {
    const raw = window.localStorage.getItem(PIN_KEY);
    const stored = raw ? JSON.parse(raw) : null;
    return typeof stored === "string" && stored === (await hashPin(pin.trim()));
  } catch { return false; }
}
