import { entryPaidAmount, isBankMethod, localDay, purchasePaidSplits } from "@/lib/format";

export type BankIncomeEntry = {
  kind: string;
  amount?: number | string | null;
  payment_method?: string | null;
};

/** Bank/UPI/card income recorded by reconciliation belongs in bank receipts too. */
export function bankIncomeTotal(entries: BankIncomeEntry[]): number {
  return entries
    .filter((entry) => entry.kind === "income" && isBankMethod(entry.payment_method))
    .reduce((total, entry) => total + (Number(entry.amount) || 0), 0);
}

/**
 * The bank side of a day, worked out at its own sections.
 *
 * A shop never closes "bank" as one number: UPI arrives on a phone, a bank
 * transfer lands in the account and card money is settled later, so each
 * channel is totalled on its own and the day close can be checked against the
 * statement. The sections are exactly the methods isBankMethod() treats as bank
 * money (upi / card / bank), which keeps the section totals adding back up to
 * the single bank figure the close stores — nothing double counted, nothing
 * quietly dropped.
 */
export const BANK_SECTIONS = [
  { id: "upi", label: "UPI", hint: "UPI / QR payments" },
  { id: "bank", label: "Bank transfer", hint: "NEFT / IMPS / deposits" },
  { id: "card", label: "Card", hint: "Card machine / swipe" },
] as const;

export type BankSectionId = (typeof BANK_SECTIONS)[number]["id"];

export const bankSectionMeta = (id: BankSectionId) =>
  BANK_SECTIONS.find((s) => s.id === id) ?? BANK_SECTIONS[0];

/** Which section a payment method belongs to, or null when it is not bank money. */
export function bankSectionFor(method: string | null | undefined): BankSectionId | null {
  if (method === "upi") return "upi";
  if (method === "bank") return "bank";
  if (method === "card") return "card";
  return null;
}

/** One bank movement, carrying just enough to show it and act on it. */
export type BankLine = {
  /** Unique per line, stable across re-renders. */
  key: string;
  source: "sale" | "token" | "entry";
  /** The real row id, so the page can find the row again to edit or delete it. */
  id: string;
  section: BankSectionId;
  direction: "in" | "out";
  amount: number;
  label: string;
  detail: string;
};

export type BankSectionTotals = { in: number; out: number; net: number };

export type BankSummary = {
  lines: BankLine[];
  sections: Record<BankSectionId, BankSectionTotals>;
  totalIn: number;
  totalOut: number;
  /** Money into the bank less money out of it, for the day or the period. */
  net: number;
  count: number;
};

type SaleLike = {
  id: string;
  total?: number | string | null;
  payment_method?: string | null;
  created_at: string;
  customer_name?: string | null;
};
type TokenLike = {
  id: string;
  token_no?: string | number | null;
  service?: string | null;
  amount?: number | string | null;
  payment_method?: string | null;
  day: string;
  customer_name?: string | null;
};
type EntryLike = {
  id: string;
  kind: string;
  description?: string | null;
  amount?: number | string | null;
  amount_paid?: number | string | null;
  payment_status?: string | null;
  payment_method?: string | null;
  entry_date: string;
  category?: string | null;
  vendor?: string | null;
  paid_at?: string | null;
};

/** A purchase payment history row (purchase_payments), kept alongside its bill. */
export type PurchasePaymentAuditLike = {
  purchase_id: string;
  amount: number | string | null;
  method?: string | null;
  paid_at: string | Date | null;
};

const sectionOrder = (id: BankSectionId) => BANK_SECTIONS.findIndex((s) => s.id === id);

const emptySections = (): Record<BankSectionId, BankSectionTotals> => ({
  upi: { in: 0, out: 0, net: 0 },
  bank: { in: 0, out: 0, net: 0 },
  card: { in: 0, out: 0, net: 0 },
});

type Accumulator = {
  lines: BankLine[];
  sections: Record<BankSectionId, BankSectionTotals>;
  totalIn: number;
  totalOut: number;
};

function addLine(acc: Accumulator, line: BankLine) {
  const bucket = acc.sections[line.section];
  if (line.direction === "in") { bucket.in += line.amount; acc.totalIn += line.amount; }
  else { bucket.out += line.amount; acc.totalOut += line.amount; }
  acc.lines.push(line);
}

function finish(acc: Accumulator, keepLines: boolean): BankSummary {
  for (const id of Object.keys(acc.sections) as BankSectionId[]) {
    acc.sections[id] = { ...acc.sections[id], net: acc.sections[id].in - acc.sections[id].out };
  }
  return {
    lines: keepLines
      ? [...acc.lines].sort(
          (a, b) =>
            sectionOrder(a.section) - sectionOrder(b.section) ||
            (a.direction === b.direction ? b.amount - a.amount : a.direction === "in" ? -1 : 1),
        )
      : [],
    sections: acc.sections,
    totalIn: acc.totalIn,
    totalOut: acc.totalOut,
    net: acc.totalIn - acc.totalOut,
    count: acc.lines.length,
  };
}

function collect(
  sales: SaleLike[],
  tokens: TokenLike[],
  entries: EntryLike[],
  keepDay: (day: string) => boolean,
  keepLines: boolean,
  payments?: PurchasePaymentAuditLike[] | null,
): BankSummary {
  const acc: Accumulator = { lines: [], sections: emptySections(), totalIn: 0, totalOut: 0 };
  const round2 = (n: number) => Math.round(n * 100) / 100;

  for (const s of sales ?? []) {
    if (!keepDay(localDay(s.created_at))) continue;
    const section = bankSectionFor(s.payment_method);
    if (!section) continue;
    const amount = Number(s.total) || 0;
    if (amount === 0) continue;
    addLine(acc, {
      key: `sale:${s.id}`,
      source: "sale",
      id: s.id,
      section,
      direction: "in",
      amount,
      label: s.customer_name || "Walk-in",
      detail: "POS sale",
    });
  }

  for (const t of tokens ?? []) {
    if (!keepDay(t.day)) continue;
    const section = bankSectionFor(t.payment_method);
    if (!section) continue;
    const amount = Number(t.amount) || 0;
    if (amount === 0) continue;
    addLine(acc, {
      key: `token:${t.id}`,
      source: "token",
      id: t.id,
      section,
      direction: "in",
      amount,
      label: `Token ${t.token_no ?? "—"} · ${t.customer_name || "Walk-in"}`,
      detail: t.service || "Token",
    });
  }

  for (const e of entries ?? []) {
    if (e.kind === "income") {
      if (!keepDay(e.entry_date)) continue;
      const section = bankSectionFor(e.payment_method);
      if (!section) continue;
      const amount = round2(Number(e.amount) || 0);
      if (amount === 0) continue;
      addLine(acc, {
        key: `entry:${e.id}`,
        source: "entry",
        id: e.id,
        section,
        direction: "in",
        amount,
        label: e.description || "Income",
        detail: [e.category, e.vendor].filter(Boolean).join(" · ") || "Other income",
      });
      continue;
    }
    // A purchase's money moves on the day each payment was made (the part
    // payment recorded today shows in today's bank sections, not on the bill
    // date). Expenses book whole on their entry day.
    const splits = e.kind === "purchase"
      ? purchasePaidSplits(e as never, payments?.filter((p) => p.purchase_id === e.id))
      : [{ day: e.entry_date, amount: entryPaidAmount(e), method: e.payment_method ?? "cash" }];
    for (const split of splits) {
      if (!keepDay(split.day)) continue;
      const section = bankSectionFor(split.method);
      if (!section) continue;
      const amount = round2(split.amount);
      if (amount === 0) continue;
      addLine(acc, {
        key: `entry:${e.id}:${split.day}:${split.method}`,
        source: "entry",
        id: e.id,
        section,
        direction: "out",
        amount,
        label: e.description || "Expense",
        detail: [e.category, e.vendor].filter(Boolean).join(" · ") || "Expense",
      });
    }
  }

  return finish(acc, keepLines);
}

/** Every UPI / card / bank transfer movement on one day, broken out by section. */
export function bankSummaryForDay(
  sales: SaleLike[],
  tokens: TokenLike[],
  entries: EntryLike[],
  day: string,
  payments?: PurchasePaymentAuditLike[] | null,
): BankSummary {
  return collect(sales, tokens, entries, (d) => d === day, true, payments);
}

/** The same breakdown across a whole period — totals only, no line list. */
export function bankSummaryForRange(
  sales: SaleLike[],
  tokens: TokenLike[],
  entries: EntryLike[],
  payments?: PurchasePaymentAuditLike[] | null,
): BankSummary {
  return collect(sales, tokens, entries, () => true, false, payments);
}
