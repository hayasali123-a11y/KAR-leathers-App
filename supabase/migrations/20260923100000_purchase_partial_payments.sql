-- 1) Purchases can be part-paid: amount_paid tracks what has gone to the vendor so far.
ALTER TABLE public.expenses
  ADD COLUMN IF NOT EXISTS amount_paid NUMERIC(12,2) NOT NULL DEFAULT 0;

-- 2) A purchase is "received" when the goods actually arrived (bill may still be unpaid).
ALTER TABLE public.expenses
  ADD COLUMN IF NOT EXISTS received BOOLEAN NOT NULL DEFAULT false;

-- 3) Allow the "partial" payment status alongside pending/paid.
ALTER TABLE public.expenses
  DROP CONSTRAINT IF EXISTS expenses_payment_status_check;
ALTER TABLE public.expenses
  ADD CONSTRAINT expenses_payment_status_check CHECK (payment_status IN ('pending', 'partial', 'paid'));
