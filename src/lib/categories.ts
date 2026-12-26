/** Stock categories for inventory + POS. Admin-editable, persisted per device. */
export const DEFAULT_CATEGORIES = [
  "Medicines",
  "Syrups",
  "Tablets",
  "Ointments",
  "Supplements",
  "Water bottle",
  "General",
] as const;

const KEY = "cds.stock.categories";

function clean(list: unknown): string[] {
  if (!Array.isArray(list)) return [];
  const out: string[] = [];
  for (const v of list) {
    const s = String(v ?? "").trim();
    if (s && !out.some((x) => x.toLowerCase() === s.toLowerCase())) out.push(s);
  }
  return out;
}

/** The admin-configured category list (falls back to defaults). */
export function getCategories(): string[] {
  if (typeof window === "undefined") return [...DEFAULT_CATEGORIES];
  try {
    const raw = window.localStorage.getItem(KEY);
    if (!raw) return [...DEFAULT_CATEGORIES];
    const list = clean(JSON.parse(raw));
    return list.length ? list : [...DEFAULT_CATEGORIES];
  } catch {
    return [...DEFAULT_CATEGORIES];
  }
}

export function saveCategories(list: string[]) {
  if (typeof window === "undefined") return;
  try { window.localStorage.setItem(KEY, JSON.stringify(clean(list))); } catch { /* ignore */ }
}

export function resetCategories() {
  if (typeof window === "undefined") return;
  try { window.localStorage.removeItem(KEY); } catch { /* ignore */ }
}

/** Configured categories merged with any extra ones already present in the data. */
export function mergeCategories(rows: { category?: string | null }[]): string[] {
  const configured = getCategories();
  const seen = new Set(configured.map((c) => c.toLowerCase()));
  const extra: string[] = [];
  for (const r of rows) {
    const c = (r.category ?? "").trim();
    if (c && !seen.has(c.toLowerCase())) { seen.add(c.toLowerCase()); extra.push(c); }
  }
  return [...configured, ...extra.sort((a, b) => a.localeCompare(b))];
}
