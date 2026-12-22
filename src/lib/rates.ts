// Rate tables: GST and cess for the ledger.
export interface RateRow {
  id: string;
  name: string;
  rate: number;
  cess: number;
}

export const RATES: RateRow[] = [
  { id: "r0", name: "Zero rated", rate: 0, cess: 0 },
  { id: "r5", name: "5 percent", rate: 5, cess: 0 },
  { id: "r12", name: "12 percent", rate: 12, cess: 0 },
  { id: "r18", name: "18 percent", rate: 18, cess: 0 },
  { id: "r28", name: "28 percent", rate: 28, cess: 0 },
];

export function rateById(id: string): RateRow | undefined {
  return RATES.find((row) => row.id === id);
}
