-- 1) Day close keeps the two balances apart: cash in the drawer vs money that went
--    to the bank (UPI / card / bank transfer). digital_total is kept in sync for
--    older clients so nothing breaks while devices update.
ALTER TABLE public.day_closes
  ADD COLUMN IF NOT EXISTS bank_total NUMERIC(12,2) NOT NULL DEFAULT 0;

-- 2) Speed up the per-day token lookups used by the Ledger and Dashboard.
CREATE INDEX IF NOT EXISTS tokens_day_seq_idx ON public.tokens (day, seq);
