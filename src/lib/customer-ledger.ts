// Customer ledger: opening balance, payments and charges.
export interface LedgerRow {
  id: string;
  customer_id: string;
  date: string;
  description: string;
  amount: number;
  direction: "debit" | "credit";
}

export function customerBalance(rows: LedgerRow[]): number {
  return rows.reduce((total, row) => total + (row.direction === "debit" ? row.amount : -row.amount), 0);
}

export function splitByMonth(rows: LedgerRow[]): Map<string, number> {
  const totals = new Map<string, number>();
  for (const row of rows) {
    const month = row.date.slice(0, 7);
    totals.set(month, (totals.get(month) ?? 0) + (row.direction === "debit" ? row.amount : -row.amount));
  }
  return totals;
}
