-- POS credit bills: the bill and the goods go out now, the payment comes later.
-- The sale keeps payment_method = 'credit' for its whole life. Each collection
-- is stored in sale_payments and also booked as income on its own day, so the
-- money only enters cash / bank when it is actually received.

-- 1) 'credit' payment method for bills paid later.
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_enum e
    JOIN pg_type t ON t.oid = e.enumtypid
    WHERE t.typname = 'payment_method' AND e.enumlabel = 'credit'
  ) THEN
    ALTER TYPE public.payment_method ADD VALUE 'credit';
  END IF;
END $$;

-- 2) How much of a sale has been paid so far.
ALTER TABLE public.sales
  ADD COLUMN IF NOT EXISTS payment_status text NOT NULL DEFAULT 'paid',
  ADD COLUMN IF NOT EXISTS amount_paid NUMERIC(12,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS paid_at timestamptz;

ALTER TABLE public.sales DROP CONSTRAINT IF EXISTS sales_payment_status_check;
ALTER TABLE public.sales
  ADD CONSTRAINT sales_payment_status_check CHECK (payment_status IN ('pending', 'partial', 'paid'));

-- Existing bills were paid when they were rung up.
UPDATE public.sales
SET amount_paid = total,
    payment_status = 'paid',
    paid_at = COALESCE(paid_at, created_at)
WHERE payment_method::text <> 'credit'
  AND COALESCE(amount_paid, 0) = 0;

UPDATE public.sales
SET paid_at = COALESCE(paid_at, created_at)
WHERE payment_method::text <> 'credit' AND payment_status = 'paid' AND paid_at IS NULL;

CREATE INDEX IF NOT EXISTS sales_payment_status_idx ON public.sales (payment_status);

-- 3) Every collection against a credit bill (full or part).
CREATE TABLE IF NOT EXISTS public.sale_payments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  sale_id UUID NOT NULL REFERENCES public.sales(id) ON DELETE CASCADE,
  amount NUMERIC(12,2) NOT NULL,
  method public.payment_method NOT NULL DEFAULT 'cash',
  paid_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  note TEXT,
  created_by UUID REFERENCES auth.users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_sale_payments_sale ON public.sale_payments (sale_id);
ALTER TABLE public.sale_payments ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "sp read" ON public.sale_payments;
DROP POLICY IF EXISTS "sp insert" ON public.sale_payments;
DROP POLICY IF EXISTS "sp delete admin" ON public.sale_payments;
CREATE POLICY "sp read" ON public.sale_payments FOR SELECT TO authenticated USING (true);
CREATE POLICY "sp insert" ON public.sale_payments FOR INSERT TO authenticated WITH CHECK (true);
CREATE POLICY "sp delete admin" ON public.sale_payments
  FOR DELETE TO authenticated USING (public.has_role(auth.uid(), 'admin'));
GRANT SELECT, INSERT, UPDATE, DELETE ON public.sale_payments TO authenticated;
GRANT ALL ON public.sale_payments TO service_role;

-- 4) Record a collection against a credit bill and its history line atomically.
--    The bill keeps payment_method = 'credit' so the same rupee is never
--    counted twice: the collection books as income on the day it was paid.
CREATE OR REPLACE FUNCTION public.record_sale_payment(
  p_sale_id uuid,
  p_amount numeric,
  p_method public.payment_method,
  p_note text DEFAULT NULL,
  p_paid_at timestamptz DEFAULT NULL
) RETURNS public.sales
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  sale public.sales;
  next_paid numeric;
  next_status text;
  paid_ts timestamptz;
BEGIN
  IF p_amount IS NULL OR p_amount <= 0 THEN
    RAISE EXCEPTION 'Payment amount must be greater than zero';
  END IF;

  SELECT * INTO sale FROM public.sales WHERE id = p_sale_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Bill not found';
  END IF;
  IF sale.payment_method::text <> 'credit' THEN
    RAISE EXCEPTION 'This bill is not a credit bill';
  END IF;

  next_paid := COALESCE(sale.amount_paid, 0)::numeric + p_amount;
  IF next_paid > sale.total::numeric + 0.001 THEN
    RAISE EXCEPTION 'Payment is greater than the balance due';
  END IF;
  next_paid := LEAST(sale.total::numeric, next_paid);
  next_status := CASE WHEN next_paid >= sale.total::numeric - 0.001 THEN 'paid' ELSE 'partial' END;
  paid_ts := COALESCE(p_paid_at, now());

  INSERT INTO public.sale_payments (sale_id, amount, method, paid_at, note, created_by)
  VALUES (p_sale_id, p_amount, p_method, paid_ts, p_note, auth.uid());

  UPDATE public.sales
  SET amount_paid = next_paid,
      payment_status = next_status,
      paid_at = paid_ts
  WHERE id = p_sale_id
  RETURNING * INTO sale;

  RETURN sale;
END;
$$;
GRANT EXECUTE ON FUNCTION public.record_sale_payment(uuid, numeric, public.payment_method, text, timestamptz) TO authenticated;
