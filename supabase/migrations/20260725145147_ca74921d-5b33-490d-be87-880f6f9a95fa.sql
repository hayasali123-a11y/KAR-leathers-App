ALTER TABLE public.expenses
  ADD COLUMN IF NOT EXISTS category text,
  ADD COLUMN IF NOT EXISTS vendor text,
  ADD COLUMN IF NOT EXISTS notes text;
CREATE INDEX IF NOT EXISTS expenses_entry_date_idx ON public.expenses (entry_date DESC);
CREATE INDEX IF NOT EXISTS expenses_category_idx ON public.expenses (category);