export const money = (n: number | string | null | undefined) => {
  const v = typeof n === "string" ? parseFloat(n) : (n ?? 0);
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2,
  }).format(v || 0);
};

export const shortDate = (d: string | Date | null | undefined) => {
  if (!d) return "—";
  const date = typeof d === "string" ? new Date(d) : d;
  if (isNaN(date.getTime())) return "—";
  return date.toLocaleString("en-IN", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
};

const pad2 = (n: number) => String(n).padStart(2, "0");

/** Local calendar day (YYYY-MM-DD) of a date. The shop's day starts at midnight where the shop is. */
export const localDay = (d: Date | string | number = new Date()) => {
  const x = d instanceof Date ? d : new Date(d);
  return `${x.getFullYear()}-${pad2(x.getMonth() + 1)}-${pad2(x.getDate())}`;
};

/** Today's local date. (It used to be the UTC date, which flipped at 5:30 AM in India, not at midnight.) */
export const today = () => localDay(new Date());

/** Move a YYYY-MM-DD day forwards / backwards by whole days. */
export const addDays = (day: string, n: number) => {
  const [y, m, d] = day.split("-").map(Number);
  return localDay(new Date(y, m - 1, d + n));
};

/** "Sun 20 Sep" style label for a YYYY-MM-DD day. */
export const dayLabel = (day: string) => {
  const [y, m, d] = day.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString("en-IN", { weekday: "short", day: "2-digit", month: "short" });
};
/** UPI, card and bank-transfer payments land in the bank; only cash stays in the drawer. */
export const isBankMethod = (m: string | null | undefined) => m === "upi" || m === "card" || m === "bank";

/**
 * ISO timestamp for a chosen calendar day: the real time when it is today,
 * noon on that day when the sale/token is back-dated (so it lands inside the
 * chosen day for every ledger and day-close calculation).
 */
export const dayToIso = (day: string) => {
  if (day === today()) return new Date().toISOString();
  return new Date(`${day}T12:00:00`).toISOString();
};

/**
 * The settled part of a ledger entry: a purchase only costs money once it is
 * paid — pending bills count 0, part-paid bills count what has been paid so
 * far, and a fully paid bill counts in full. Other entries settle immediately.
 */
export const entryPaidAmount = (e: {
  kind?: string | null; amount?: number | string | null;
  amount_paid?: number | string | null; payment_status?: string | null;
}) => {
  if (e.kind !== "purchase") return Number(e.amount) || 0;
  if (e.payment_status === "paid") return Number(e.amount) || 0;
  // A row with neither payment field is one saved before purchase payments were
  // tracked (or while those columns are missing from the database), so it
  // counts as settled in full rather than as unpaid.
  if (e.payment_status == null && e.amount_paid == null) return Number(e.amount) || 0;
  return Math.min(Number(e.amount_paid ?? 0) || 0, Number(e.amount) || 0);
};

export type PurchasePaymentAudit = {
  purchase_id: string; amount: number | string | null; method?: string | null;
  paid_at: string | Date | null;
};

/**
 * How a purchase's settled money splits over the days it was actually paid.
 *
 * A purchase used to be booked on its bill date, so the ₹400 part payment the
 * shop made today never showed in today's ledger — it silently landed on the
 * day the bill was dated. This works out the booking as the shop expects it:
 * the paid amount appears on the day the payment was made, and only the
 * unpaid remainder stays uncounted until it is paid.
 *
 * With payment history rows (purchase_payments) the split is exact — each
 * payment books on its own day. Without them, the whole paid portion is
 * booked on the latest known payment day (paid_at), falling back to the bill
 * date when the payment day is unknown, which is exactly how it read before.
 */
export const purchasePaidSplits = (
  e: {
    kind?: string | null; amount?: number | string | null;
    amount_paid?: number | string | null; payment_status?: string | null;
    payment_method?: string | null; entry_date: string; paid_at?: string | Date | null;
  },
  payments?: (PurchasePaymentAudit | null | undefined)[] | null,
): { day: string; amount: number; method: string }[] => {
  const billDay = localDay(`${e.entry_date}T12:00:00`);
  if (e.kind !== "purchase") return [{ day: billDay, amount: entryPaidAmount(e), method: e.payment_method ?? "cash" }];
  const paid = entryPaidAmount(e);
  if (paid <= 0) return [];
  const rows = (payments ?? []).filter(Boolean) as PurchasePaymentAudit[];
  const live = Math.min(Number(e.amount_paid ?? 0) || 0, Number(e.amount) || 0);
  if (rows.length && live > 0) {
    // History that covers the settled amount books the split. When it over-runs
    // (the bill amount was edited down after payments were recorded) the oldest
    // payments stay intact and the most recent one is trimmed — every settled
    // rupee still lands on the day a payment was made. When history is missing
    // rows (sums to less), it cannot be trusted: fall back whole instead of
    // silently dropping money.
    const sum = rows.reduce((a, p) => a + (Number(p.amount) || 0), 0);
    if (sum >= live - 0.005) {
      // Book the most recent payments first when the history over-runs the
      // settled amount (a payment row saved after the bill was corrected).
      let cap = live;
      const out: { day: string; amount: number; method: string }[] = [];
      for (const p of [...rows].sort((a, b) => new Date(a.paid_at ?? 0).getTime() - new Date(b.paid_at ?? 0).getTime())) {
        if (cap <= 0) break;
        const amt = Math.min(Number(p.amount) || 0, cap);
        cap -= amt;
        out.push({ day: localDay(p.paid_at ?? e.entry_date), amount: amt, method: p.method ?? e.payment_method ?? "cash" });
      }
      const merged = new Map<string, number>();
      for (const s of out) merged.set(`${s.day}|${s.method}`, (merged.get(`${s.day}|${s.method}`) ?? 0) + s.amount);
      return [...merged.entries()].map(([k, amount]) => {
        const [day, method] = k.split("|");
        return { day, amount: Math.round(amount * 100) / 100, method };
      });
    }
  }
  // No (or inconsistent) history: the whole paid portion sits on the latest
  // known payment day. A part payment stamps paid_at just like a full one, so
  // a partial payment books on the day the money actually moved; legacy bills
  // without any payment day fall back to the bill's own date.
  const day = e.paid_at ? localDay(e.paid_at) : billDay;
  return [{ day, amount: paid, method: e.payment_method ?? "cash" }];
};
