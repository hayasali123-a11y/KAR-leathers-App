/**
 * Ledger entry categories (expenses, income, purchases).
 *
 * The built-in lists are fixed, and any custom category the admin types while
 * saving an entry is remembered — it then appears in every picker and the
 * quick-expense chips, on every device (stored in app_settings like the other
 * shared settings, mirrored to localStorage so it works offline).
 */

const KEY = "cds.ledger.categories";

const BUILTIN_EXPENSE = [
  "Rent", "Salary / Wages", "Utilities", "Supplies", "Food & Beverage",
  "Transport / Fuel", "Maintenance", "Marketing", "Bank / Fees", "Tax / GST",
  "Rider / Delivery", "Packaging", "Cleaning", "Repairs", "Misc",
];
const BUILTIN_INCOME = ["Other sale", "Refund from vendor", "Interest", "Donation", "Misc income"];
const BUILTIN_PURCHASE = ["Stock / Inventory", "Equipment", "Consumables", "Packaging", "Other"];

type Store = { expense?: string[]; income?: string[]; purchase?: string[] };

function readStore(): Store {
  if (typeof window === "undefined") return {};
  try {
    const raw = window.localStorage.getItem(KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return typeof parsed === "object" && parsed ? (parsed as Store) : {};
  } catch {
    return {};
  }
}

function clean(list: unknown): string[] {
  if (!Array.isArray(list)) return [];
  const out: string[] = [];
  for (const v of list) {
    const s = String(v ?? "").trim();
    if (s && !out.some((x) => x.toLowerCase() === s.toLowerCase())) out.push(s);
  }
  return out;
}

export function builtinCategories(kind: "expense" | "income" | "purchase"): string[] {
  return kind === "income" ? [...BUILTIN_INCOME] : kind === "purchase" ? [...BUILTIN_PURCHASE] : [...BUILTIN_EXPENSE];
}

/** Built-ins first, then saved custom ones (newest last, case-insensitive unique). */
export function ledgerCategories(kind: "expense" | "income" | "purchase"): string[] {
  const custom = clean(readStore()[kind]);
  return [...builtinCategories(kind), ...custom];
}

/** Remember a typed custom category so it can be reused later. Safe offline. */
export function rememberLedgerCategory(kind: "expense" | "income" | "purchase", category: string) {
  const s = category.trim();
  if (!s) return;
  const store = readStore();
  const list = clean([...(store[kind] ?? []), s]);
  const builtins = builtinCategories(kind).map((b) => b.toLowerCase());
  if (builtins.includes(s.toLowerCase())) return; // built-ins are already options
  store[kind] = list;
  try { window.localStorage.setItem(KEY, JSON.stringify(store)); } catch { /* ignore */ }
  // Best effort publish to every device; cached copy already applied above.
  void import("@/lib/settings-sync").then(({ pushSharedSetting, SETTING_KEYS }) =>
    pushSharedSetting(SETTING_KEYS.ledgerCategories, store),
  ).catch(() => { /* offline — the local copy still applies */ });
}

export function saveLedgerCategories(store: Store) {
  if (typeof window === "undefined") return;
  try { window.localStorage.setItem(KEY, JSON.stringify(store)); } catch { /* ignore */ }
}

export function loadLedgerCategoriesFromShared(value: unknown) {
  if (typeof window === "undefined" || !value || typeof value !== "object") return;
  try { window.localStorage.setItem(KEY, JSON.stringify(value)); } catch { /* ignore */ }
}
