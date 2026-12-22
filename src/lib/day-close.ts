// Day close: the cash and bank counts at the end of a day.
export interface CloseLine {
  id: string;
  date: string;
  method: "cash" | "upi" | "bank" | "card";
  amount: number;
}

export interface DayClose extends CloseLine {
  closed_at: string | null;
}

export function totalByMethod(lines: CloseLine[]): Record<string, number> {
  const totals: Record<string, number> = {};
  for (const line of lines) {
    totals[line.method] = (totals[line.method] ?? 0) + line.amount;
  }
  return totals;
}

export function grandTotal(lines: CloseLine[]): number {
  return lines.reduce((total, line) => total + line.amount, 0);
}
