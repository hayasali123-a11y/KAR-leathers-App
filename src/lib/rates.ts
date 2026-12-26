/** Fixed rates for counter services handled by the token system. */
export const TOKEN_SERVICE_LIST = ["Consulting", "Water bottle"] as const;
export type TokenService = (typeof TOKEN_SERVICE_LIST)[number];

export type ServiceRates = Record<TokenService, number>;

const KEY = "cds.service.rates";

export const DEFAULT_RATES: ServiceRates = {
  Consulting: 100,
  "Water bottle": 20,
};

export function getRates(): ServiceRates {
  if (typeof window === "undefined") return { ...DEFAULT_RATES };
  try {
    const raw = window.localStorage.getItem(KEY);
    if (!raw) return { ...DEFAULT_RATES };
    const parsed = JSON.parse(raw) as Partial<ServiceRates>;
    const out = { ...DEFAULT_RATES };
    for (const k of TOKEN_SERVICE_LIST) {
      const v = Number(parsed?.[k]);
      if (Number.isFinite(v) && v >= 0) out[k] = v;
    }
    return out;
  } catch {
    return { ...DEFAULT_RATES };
  }
}

export function saveRates(rates: ServiceRates) {
  if (typeof window === "undefined") return;
  try { window.localStorage.setItem(KEY, JSON.stringify(rates)); } catch { /* ignore */ }
}

export function rateFor(service: string | null | undefined): number {
  if (!service) return 0;
  const rates = getRates();
  return (rates as Record<string, number>)[service] ?? 0;
}

/**
 * True when an item name is one of the token services (Consulting / Water
 * bottle), however it was typed — case and extra spaces don't matter. The POS
 * grid uses this to hide them and its checkout to reject them, so a sale is
 * never rung up in both tabs and counted twice.
 */
export function isTokenServiceName(name: string | null | undefined): boolean {
  if (!name) return false;
  const n = String(name).replace(/\s+/g, " ").trim().toLowerCase();
  return TOKEN_SERVICE_LIST.some((s) => s.toLowerCase() === n);
}
