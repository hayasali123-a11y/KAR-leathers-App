// Credit sales: bills paid later, tracked per collection.
export interface Sale {
  id: string;
  customer_id: string;
  date: string;
  total: number;
  paid: number;
}

export interface Collection {
  id: string;
  sale_id: string;
  date: string;
  amount: number;
}

export function outstanding(sale: Sale, collections: Collection[]): number {
  const paid = collections
    .filter((collection) => collection.sale_id === sale.id)
    .reduce((total, collection) => total + collection.amount, 0);
  return Math.max(0, Math.round((sale.total - paid) * 100) / 100);
}

export function unpaidDays(sale: Sale, today: string): number {
  if (outstanding(sale, []) === 0) return 0;
  const diff = Math.floor((new Date(today).getTime() - new Date(sale.date).getTime()) / 86400000);
  return Math.max(0, diff);
}
