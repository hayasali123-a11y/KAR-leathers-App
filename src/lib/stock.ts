// Stock helpers: levels, values and movements.
export interface StockItem {
  id: string;
  name: string;
  quantity: number;
  unit: string;
  rate: number;
  reorder: number;
}

export function stockValue(item: StockItem): number {
  return Math.round(item.quantity * item.rate * 100) / 100;
}

export function isLowStock(item: StockItem): boolean {
  return item.quantity <= item.reorder;
}

export function totalValue(items: StockItem[]): number {
  return items.reduce((total, item) => total + stockValue(item), 0);
}
