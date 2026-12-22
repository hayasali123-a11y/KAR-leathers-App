// Ledger categories and their default tax treatment.
export interface Category {
  id: string;
  name: string;
  kind: "income" | "expense" | "inventory";
  gst: number;
}

export const CATEGORIES: Category[] = [
  { id: "sales", name: "Sales", kind: "income", gst: 18 },
  { id: "returns", name: "Returns", kind: "income", gst: 18 },
  { id: "chemicals", name: "Chemicals", kind: "expense", gst: 18 },
  { id: "power", name: "Power", kind: "expense", gst: 12 },
  { id: "labour", name: "Labour", kind: "expense", gst: 0 },
];

export function categoryById(id: string): Category | undefined {
  return CATEGORIES.find((category) => category.id === id);
}
