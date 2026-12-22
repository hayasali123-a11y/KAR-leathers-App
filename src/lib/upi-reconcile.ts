// UPI reconciliation: match a payment to an invoice.
export interface UpiTransaction {
  id: string;
  reference: string;
  amount: number;
  date: string;
}

export interface Invoice {
  id: string;
  amount: number;
  paid: number;
}

export function matches(transaction: UpiTransaction, invoice: Invoice): boolean {
  return Math.round(transaction.amount) === Math.round(invoice.amount - invoice.paid);
}
