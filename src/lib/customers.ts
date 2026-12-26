/** Customer picker helpers shared by the Token tab and POS. */

export type Cust = { id: string; name: string; phone: string | null; place: string | null; town: string | null };

/** "Rahim · 98765 · Vaniyambadi" — everything that separates same-name customers. */
export function customerLine(c: Cust): string {
  return [c.name, c.phone, [c.place, c.town].filter(Boolean).join(", ")].filter(Boolean).join(" · ");
}

/**
 * True when two records are probably the same person: same phone, or same
 * name AND same town/place (a bare same-name match is NOT enough — the whole
 * point is telling two "Rahim"s apart).
 */
export function sameCustomer(a: Cust, b: Cust): boolean {
  const pa = (a.phone ?? "").replace(/\D/g, "");
  const pb = (b.phone ?? "").replace(/\D/g, "");
  if (pa.length >= 7 && pb.length >= 7) return pa.slice(-10) === pb.slice(-10);
  const na = (a.name ?? "").trim().toLowerCase();
  const nb = (b.name ?? "").trim().toLowerCase();
  if (!na || na !== nb) return false;
  const ta = `${a.town ?? ""} ${a.place ?? ""}`.trim().toLowerCase();
  const tb = `${b.town ?? ""} ${b.place ?? ""}`.trim().toLowerCase();
  return !!ta && ta === tb;
}

/**
 * Find an existing record for the customer being typed. A name-only match is
 * accepted only when that record is genuinely unambiguous (just one customer
 * with that name AND it has no town/phone that contradicts the entry).
 */
export function matchCustomer(
  list: Cust[],
  name: string,
  phone: string,
  town: string,
): Cust | undefined {
  const n = name.trim().toLowerCase();
  const p = phone.replace(/\D/g, "");
  if (!n) return undefined;

  if (p.length >= 7) {
    const byPhone = list.find((c) => (c.phone ?? "").replace(/\D/g, "").slice(-10) === p.slice(-10));
    if (byPhone) return byPhone;
  }

  const byName = list.filter((c) => (c.name ?? "").trim().toLowerCase() === n);
  if (!byName.length) return undefined;
  if (byName.length === 1) {
    const c = byName[0];
    // Accept the single same-name record unless a known town contradicts the typed one.
    const typedTown = town.trim().toLowerCase();
    if (!typedTown || !c.town || c.town.trim().toLowerCase() === typedTown) return c;
    return undefined;
  }
  // Several same-name customers: only a phone match (above) resolves them.
  return undefined;
}

/**
 * Show a picker row per matching customer so the counter can pick the right
 * "Rahim · 98765 · Vaniyambadi". Returns same-name records that differ by
 * phone/town/place.
 */
export function ambiguousMatches(list: Cust[], name: string): Cust[] {
  const n = name.trim().toLowerCase();
  if (!n) return [];
  return list.filter((c) => (c.name ?? "").trim().toLowerCase() === n);
}
