-- Safety net: make sure every column the purchase flow writes to really exists.
-- (If an earlier migration was not applied on the live database, Pay/Receive
-- failed with "Could not find the 'amount_paid' column" and the write was
-- dropped by the sync engine after 5 attempts — purchase changes looked like
-- they "did nothing".)

ALTER TABLE public.expenses
  ADD COLUMN IF NOT EXISTS payment_status TEXT NOT NULL DEFAULT 'paid',
  ADD COLUMN IF NOT EXISTS paid_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS amount_paid NUMERIC(12,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS received BOOLEAN NOT NULL DEFAULT false;

ALTER TABLE public.expenses
  DROP CONSTRAINT IF EXISTS expenses_payment_status_check;

-- Older app builds and offline sync queues could leave a status outside the
-- allowed set behind (and the column allowed NULLs before it was NOT NULL).
-- The CHECK re-added below validates every existing row, so coerce any stray
-- value first — otherwise one bad row fails the whole migration.
UPDATE public.expenses
SET payment_status = CASE
      WHEN kind = 'purchase' AND COALESCE(amount_paid, 0) >= COALESCE(amount, 0) THEN 'paid'
      WHEN kind = 'purchase' AND COALESCE(amount_paid, 0) > 0 THEN 'partial'
      WHEN kind = 'purchase' THEN 'pending'
      ELSE 'paid'
    END
WHERE payment_status IS DISTINCT FROM 'pending'
  AND payment_status IS DISTINCT FROM 'partial'
  AND payment_status IS DISTINCT FROM 'paid';

ALTER TABLE public.expenses
  ADD CONSTRAINT expenses_payment_status_check CHECK (payment_status IN ('pending', 'partial', 'paid'));

-- Default old rows to settled so they never look unpaid.
UPDATE public.expenses
SET payment_status = 'paid', paid_at = COALESCE(paid_at, created_at)
WHERE kind <> 'purchase' AND payment_status <> 'paid';

UPDATE public.expenses
SET payment_status = 'paid', paid_at = COALESCE(paid_at, created_at)
WHERE kind = 'purchase' AND payment_status IS NULL;

-- 'bank' payment method (bank-transfer payments used to be rejected by the enum).
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_enum e
    JOIN pg_type t ON t.oid = e.enumtypid
    WHERE t.typname = 'payment_method' AND e.enumlabel = 'bank'
  ) THEN
    ALTER TYPE public.payment_method ADD VALUE 'bank';
  END IF;
END $$;
