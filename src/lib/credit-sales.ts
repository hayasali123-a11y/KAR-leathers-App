/** Helpers for POS credit bills (bill raised now, payment collected later). */

export type SaleMoney = {
  id: string;
  total?: number | string | null;
  payment_method?: string | null;
  payment_status?: string | null;
  amount_paid?: number | string | null;
  paid_at?: string | null;
  created_at?: string | null;
  customer_id?: string | null;
  customer_name?: string | null;
};

/** A credit bill keeps this method for its whole life. */
export const isCreditMethod = (m: string | null | undefined) => m === "credit";

/** True for a bill that was raised on credit. */
export const isCreditSale = (s: Pick<SaleMoney, "payment_method" | "payment_status">) =>
  s.payment_method === "credit" || s.payment_status === "pending" || s.payment_status === "partial";

/** Money already received for this bill. Normal bills are settled when rung up. */
export const salePaidAmount = (s: SaleMoney) => {
  const total = Number(s.total) || 0;
  if (!isCreditMethod(s.payment_method)) return total;
  if (s.payment_status === "paid") return total;
  return Math.min(total, Number(s.amount_paid ?? 0) || 0);
};

/** Still owed by the customer on this bill. */
export const saleDue = (s: SaleMoney) => {
  const due = (Number(s.total) || 0) - salePaidAmount(s);
  return Math.max(0, Math.round(due * 100) / 100);
};
