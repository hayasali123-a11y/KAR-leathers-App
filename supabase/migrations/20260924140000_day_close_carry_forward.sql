-- Carry the net ledger balance from one day close into the next day.
ALTER TABLE public.day_closes
  ADD COLUMN IF NOT EXISTS opening_balance NUMERIC(12,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS closing_balance NUMERIC(12,2) NOT NULL DEFAULT 0;

-- Existing closes only stored each day's net movement. Reconstruct their
-- cumulative balance so the first new close starts from the correct history.
WITH running AS (
  SELECT
    day,
    SUM(net_total) OVER (ORDER BY day ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW) AS cumulative
  FROM public.day_closes
)
UPDATE public.day_closes dc
SET
  closing_balance = running.cumulative,
  opening_balance = running.cumulative - dc.net_total
FROM running
WHERE running.day = dc.day;

CREATE INDEX IF NOT EXISTS day_closes_day_idx ON public.day_closes(day);
