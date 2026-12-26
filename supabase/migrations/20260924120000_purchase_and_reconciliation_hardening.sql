-- Purchase payments and durable UPI/bank reconciliation.
-- This migration is additive and safe to re-run.

-- Record a purchase payment and its audit line atomically. The app also has
-- a verified direct-write fallback for databases that have not deployed this
-- function yet.
CREATE OR REPLACE FUNCTION public.record_purchase_payment(
  p_purchase_id uuid,
  p_amount numeric,
  p_method public.payment_method,
  p_note text DEFAULT NULL
) RETURNS public.expenses
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  purchase public.expenses;
  next_paid numeric;
  next_status text;
BEGIN
  IF p_amount IS NULL OR p_amount <= 0 THEN
    RAISE EXCEPTION 'Payment amount must be greater than zero';
  END IF;

  SELECT * INTO purchase
  FROM public.expenses
  WHERE id = p_purchase_id AND kind = 'purchase'
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Purchase not found';
  END IF;

  next_paid := LEAST(purchase.amount::numeric, COALESCE(purchase.amount_paid, 0)::numeric + p_amount);
  IF next_paid < COALESCE(purchase.amount_paid, 0)::numeric + p_amount THEN
    RAISE EXCEPTION 'Payment is greater than the balance due';
  END IF;

  next_status := CASE
    WHEN next_paid >= purchase.amount::numeric - 0.001 THEN 'paid'
    WHEN next_paid > 0 THEN 'partial'
    ELSE 'pending'
  END;

  INSERT INTO public.purchase_payments (purchase_id, amount, method, paid_at, note, created_by)
  VALUES (p_purchase_id, p_amount, p_method, now(), p_note, auth.uid());

  UPDATE public.expenses
  SET amount_paid = next_paid,
      payment_method = p_method,
      payment_status = next_status,
      paid_at = CASE WHEN next_status = 'paid' THEN now() ELSE paid_at END
  WHERE id = p_purchase_id
  RETURNING * INTO purchase;

  RETURN purchase;
END;
$$;

GRANT EXECUTE ON FUNCTION public.record_purchase_payment(uuid, numeric, public.payment_method, text) TO authenticated;

-- Reconciliation batches make every import reviewable after the dialog closes.
CREATE TABLE IF NOT EXISTS public.bank_reconciliations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  statement_date date NOT NULL,
  status text NOT NULL DEFAULT 'review' CHECK (status IN ('review', 'completed')),
  credit_total numeric(14,2) NOT NULL DEFAULT 0,
  debit_total numeric(14,2) NOT NULL DEFAULT 0,
  matched_count integer NOT NULL DEFAULT 0,
  unmatched_count integer NOT NULL DEFAULT 0,
  created_by uuid REFERENCES auth.users(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  completed_at timestamptz
);

CREATE TABLE IF NOT EXISTS public.bank_reconciliation_items (
  id uuid PRIMARY KEY,
  batch_id uuid NOT NULL REFERENCES public.bank_reconciliations(id) ON DELETE CASCADE,
  transaction_date date NOT NULL,
  description text NOT NULL,
  reference text,
  amount numeric(14,2) NOT NULL,
  status text NOT NULL DEFAULT 'unmatched' CHECK (status IN ('matched', 'near', 'unmatched', 'ignored', 'recorded')),
  matched_kind text,
  matched_id uuid,
  difference numeric(14,2) NOT NULL DEFAULT 0,
  note text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_bank_recon_items_batch ON public.bank_reconciliation_items(batch_id);
CREATE INDEX IF NOT EXISTS idx_bank_recon_batches_created ON public.bank_reconciliations(created_at DESC);

ALTER TABLE public.bank_reconciliations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bank_reconciliation_items ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "bank recon batches read" ON public.bank_reconciliations;
DROP POLICY IF EXISTS "bank recon batches write" ON public.bank_reconciliations;
CREATE POLICY "bank recon batches read" ON public.bank_reconciliations FOR SELECT TO authenticated USING (true);
CREATE POLICY "bank recon batches write" ON public.bank_reconciliations FOR ALL TO authenticated USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "bank recon items read" ON public.bank_reconciliation_items;
DROP POLICY IF EXISTS "bank recon items write" ON public.bank_reconciliation_items;
CREATE POLICY "bank recon items read" ON public.bank_reconciliation_items FOR SELECT TO authenticated USING (true);
CREATE POLICY "bank recon items write" ON public.bank_reconciliation_items FOR ALL TO authenticated USING (true) WITH CHECK (true);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.bank_reconciliations TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.bank_reconciliation_items TO authenticated;

-- Staff can still maintain their operational shared settings, but nobody except
-- an admin can rewrite staff grants or the day-close password.
DROP POLICY IF EXISTS "settings write" ON public.app_settings;
DROP POLICY IF EXISTS "settings update" ON public.app_settings;
DROP POLICY IF EXISTS "settings delete" ON public.app_settings;
CREATE POLICY "settings protected write" ON public.app_settings FOR INSERT TO authenticated
  WITH CHECK (key NOT IN ('cds.staff.permissions.v1', 'cds.dayclose.pin.v1') OR public.has_role(auth.uid(), 'admin'));
CREATE POLICY "settings protected update" ON public.app_settings FOR UPDATE TO authenticated
  USING (key NOT IN ('cds.staff.permissions.v1', 'cds.dayclose.pin.v1') OR public.has_role(auth.uid(), 'admin'))
  WITH CHECK (key NOT IN ('cds.staff.permissions.v1', 'cds.dayclose.pin.v1') OR public.has_role(auth.uid(), 'admin'));
CREATE POLICY "settings protected delete" ON public.app_settings FOR DELETE TO authenticated
  USING (key NOT IN ('cds.staff.permissions.v1', 'cds.dayclose.pin.v1') OR public.has_role(auth.uid(), 'admin'));
