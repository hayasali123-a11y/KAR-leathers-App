-- 1) Tokens now record how the customer paid (Consulting / Water bottle are sold from
--    the Token tab, so they need the same payment_method column as sales/expenses).
ALTER TABLE public.tokens
  ADD COLUMN IF NOT EXISTS payment_method public.payment_method NOT NULL DEFAULT 'cash';

-- 2) A purchase is not finished until payment is recorded against it. Expense and income
--    rows are always instantly "paid"; only a purchase can sit as "pending" first.
ALTER TABLE public.expenses
  ADD COLUMN IF NOT EXISTS payment_status text NOT NULL DEFAULT 'paid',
  ADD COLUMN IF NOT EXISTS paid_at timestamptz;

ALTER TABLE public.expenses
  DROP CONSTRAINT IF EXISTS expenses_payment_status_check;
ALTER TABLE public.expenses
  ADD CONSTRAINT expenses_payment_status_check CHECK (payment_status IN ('pending', 'paid'));

-- Existing rows (created before this column existed) are treated as already paid.
UPDATE public.expenses SET payment_status = 'paid', paid_at = COALESCE(paid_at, created_at) WHERE payment_status IS NULL;

-- 3) Day close now stores the note-by-note cash count used to verify the drawer.
ALTER TABLE public.day_closes
  ADD COLUMN IF NOT EXISTS denominations jsonb;

-- 4) Water bottle (sold from the Token tab) is now a real inventory item, so its stock can
--    go up (Inventory) and down (each token sold) like any other product.
ALTER TABLE public.tokens
  ADD COLUMN IF NOT EXISTS item_id uuid REFERENCES public.inventory_items(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS quantity numeric NOT NULL DEFAULT 1;
