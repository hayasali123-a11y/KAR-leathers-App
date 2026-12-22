// Legacy token sales kept for older records.
export interface LegacyTokenSale {
  id: string;
  token_no: string;
  customer: string;
  amount: number;
  date: string;
}

export function legacyTotal(rows: LegacyTokenSale[]): number {
  return rows.reduce((total, row) => total + Number(row.amount || 0), 0);
}
