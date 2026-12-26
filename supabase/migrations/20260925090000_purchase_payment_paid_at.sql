-- Purchases: let the shop choose the payment date when recording a payment.
-- Before this, record_purchase_payment stamped paid_at with now(), so a bill
-- paid yesterday but recorded today landed on the wrong day's books.
-- Additive and safe to re-run. The app works with or without this update:
-- the old 4-arg signature stays valid and the app corrects paid_at itself
-- through the direct-write fallback when the function is outdated.

CREATE OR REPLACE FUNCTION public.record_purchase_payment(
  p_purchase_id uuid,
  p_amount numeric,
  p_method public.payment_method,
  p_note text DEFAULT NULL,
  p_paid_at timestamptz DEFAULT NULL
) RETURNS public.expenses
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  purchase public.expenses;
  next_paid numeric;
  next_status text;
  paid_ts timestamptz;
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

  -- Chosen payment date; "now" when the caller does not send one.
  paid_ts := COALESCE(p_paid_at, now());

  INSERT INTO public.purchase_payments (purchase_id, amount, method, paid_at, note, created_by)
  VALUES (p_purchase_id, p_amount, p_method, paid_ts, p_note, auth.uid());

  UPDATE public.expenses
  SET amount_paid = next_paid,
      payment_method = p_method,
      payment_status = next_status,
      -- Every payment stamps its own day — full or part — so the paid portion
      -- books in the ledger on the day the money actually moved.
      paid_at = paid_ts
  WHERE id = p_purchase_id
  RETURNING * INTO purchase;

  RETURN purchase;
END;
$$;

GRANT EXECUTE ON FUNCTION public.record_purchase_payment(uuid, numeric, public.payment_method, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.record_purchase_payment(uuid, numeric, public.payment_method, text, timestamptz) TO authenticated;

-- Bills paid before the app started stamping part payments carry no payment
-- day; book their settled portion on the day of their last payment history
-- row, falling back to the bill date when no history exists either.
UPDATE public.expenses e
SET paid_at = COALESCE(
  (SELECT max(p.paid_at) FROM public.purchase_payments p WHERE p.purchase_id = e.id),
  e.entry_date::timestamptz + interval '12 hours'
)
WHERE e.kind = 'purchase'
  AND e.paid_at IS NULL
  AND COALESCE(e.amount_paid, 0) > 0;
