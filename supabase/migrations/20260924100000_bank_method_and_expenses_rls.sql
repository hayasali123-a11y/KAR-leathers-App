-- 1) The purchase "Record payment" dialog offers "Bank transfer", but the
--    payment_method enum only had cash/card/upi/other — so every bank payment
--    was rejected by the database and silently dropped by the sync engine.
ALTER TYPE public.payment_method ADD VALUE IF NOT EXISTS 'bank';

-- 2) Ledger entries (purchases, expenses, income) were admin-only at the database
--    level, so a staff member granted "Record purchase payments" or
--    "Receive purchase stock" in Settings → Staff access still failed.
--    The app decides who may do what; the database now allows any signed-in
--    account to read and write, and keeps deletes admin-only.
DROP POLICY IF EXISTS "exp admin all" ON public.expenses;

CREATE POLICY "exp read" ON public.expenses
  FOR SELECT TO authenticated USING (true);

CREATE POLICY "exp insert" ON public.expenses
  FOR INSERT TO authenticated WITH CHECK (true);

CREATE POLICY "exp update" ON public.expenses
  FOR UPDATE TO authenticated USING (true) WITH CHECK (true);

CREATE POLICY "exp delete admin" ON public.expenses
  FOR DELETE TO authenticated USING (public.has_role(auth.uid(), 'admin'));
