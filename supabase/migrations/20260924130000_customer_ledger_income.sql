-- Link manual income entries in the Ledger to one of the shop's customers.
ALTER TABLE public.expenses
  ADD COLUMN IF NOT EXISTS customer_id UUID REFERENCES public.customers(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS customer_name TEXT;

CREATE INDEX IF NOT EXISTS expenses_customer_id_idx ON public.expenses(customer_id);
CREATE INDEX IF NOT EXISTS expenses_customer_name_idx ON public.expenses(lower(customer_name));

-- Older income entries used the vendor/"paid to" field for the person who paid.
-- Backfill only when the name identifies exactly one customer, so same-name
-- customers are never silently merged.
WITH unique_names AS (
  SELECT lower(btrim(name)) AS normalized_name, min(id::text)::uuid AS customer_id
  FROM public.customers
  GROUP BY lower(btrim(name))
  HAVING count(*) = 1
)
UPDATE public.expenses e
SET customer_id = u.customer_id,
    customer_name = c.name
FROM unique_names u
JOIN public.customers c ON c.id = u.customer_id
WHERE e.kind = 'income'
  AND e.customer_id IS NULL
  AND lower(btrim(coalesce(e.vendor, ''))) = u.normalized_name;

-- Keep the readable name in sync when a customer record is renamed.
CREATE OR REPLACE FUNCTION public.sync_expense_customer_name()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF NEW.customer_id IS NOT NULL THEN
    SELECT name INTO NEW.customer_name FROM public.customers WHERE id = NEW.customer_id;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_expenses_customer_name ON public.expenses;
CREATE TRIGGER trg_expenses_customer_name
BEFORE INSERT OR UPDATE OF customer_id ON public.expenses
FOR EACH ROW EXECUTE FUNCTION public.sync_expense_customer_name();
