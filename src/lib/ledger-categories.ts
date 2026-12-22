// Ledger categories for the day ledger.
export const LEDGER_CATEGORIES = [
  "Sales",
  "Returns",
  "Cash received",
  "UPI received",
  "Bank receipt",
  "Purchase",
  "Salary",
  "Power",
  "Transport",
  "Other expense",
] as const;

export type LedgerCategory = (typeof LEDGER_CATEGORIES)[number];
