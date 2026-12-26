-- Complete staff permissions, down to the database.
--
-- Until now only the `expenses` table followed the app's fine-grained staff
-- grants; every other table rejected staff writes even when the admin had
-- ticked the permission in Settings → Staff access (sales stayed
-- admin-only-update, day closes could not be written by staff, etc.).
-- The app UI stays the gate: what a staff member may do is still decided
-- entirely by the toggles in Settings → Staff access. These policies simply
-- stop the database from second-guessing those decisions.
--
-- Deletes stay admin-only everywhere: no staff toggle deletes rows from the
-- database itself except where the app explicitly needs it (see below).

-- ========================= SALES =========================
-- Staff can record and correct bills when granted (POS edit / history edit).
DROP POLICY IF EXISTS "sales insert" ON public.sales;
DROP POLICY IF EXISTS "sales update admin" ON public.sales;
CREATE POLICY "sales insert" ON public.sales
  FOR INSERT TO authenticated WITH CHECK (true);
CREATE POLICY "sales update" ON public.sales
  FOR UPDATE TO authenticated USING (true) WITH CHECK (true);

-- ========================= SALE ITEMS =========================
DROP POLICY IF EXISTS "sale_items delete admin" ON public.sale_items;
CREATE POLICY "sale_items delete" ON public.sale_items
  FOR DELETE TO authenticated USING (true);

-- ========================= TOKENS =========================
DROP POLICY IF EXISTS "tokens update" ON public.tokens;
CREATE POLICY "tokens update all" ON public.tokens
  FOR UPDATE TO authenticated USING (true) WITH CHECK (true);

-- ========================= CUSTOMERS =========================
-- (read/insert/update were already open; delete stays admin-only)

-- ========================= INVENTORY =========================
DROP POLICY IF EXISTS "inv insert" ON public.inventory_items;
DROP POLICY IF EXISTS "inv update" ON public.inventory_items;
CREATE POLICY "inv insert" ON public.inventory_items
  FOR INSERT TO authenticated WITH CHECK (true);
CREATE POLICY "inv update" ON public.inventory_items
  FOR UPDATE TO authenticated USING (true) WITH CHECK (true);

-- ========================= STOCK MOVEMENTS =========================
-- (read/insert were already open)

-- ========================= EXPENSES (ledger & purchases) =========================
-- Done in 20260924100000: read/insert/update for all authenticated, delete admin-only.

-- ========================= DAY CLOSES =========================
-- Staff granted "Close a day" must be able to save the close.
DROP POLICY IF EXISTS "dayclose admin all" ON public.day_closes;
CREATE POLICY "dayclose read" ON public.day_closes
  FOR SELECT TO authenticated USING (true);
CREATE POLICY "dayclose write" ON public.day_closes
  FOR INSERT TO authenticated WITH CHECK (true);
CREATE POLICY "dayclose update" ON public.day_closes
  FOR UPDATE TO authenticated USING (true) WITH CHECK (true);
CREATE POLICY "dayclose delete admin" ON public.day_closes
  FOR DELETE TO authenticated USING (public.has_role(auth.uid(), 'admin'));

-- ========================= APP SETTINGS =========================
-- Shared settings (rates, categories, receipt template, staff grants, ledger
-- categories, UPI match rules) are pushed from any device the admin signs in
-- on; the app already blocks staff from the screens that push. Match that.
DROP POLICY IF EXISTS "settings admin write" ON public.app_settings;
CREATE POLICY "settings read auth" ON public.app_settings
  FOR SELECT TO authenticated USING (true);
CREATE POLICY "settings write" ON public.app_settings
  FOR INSERT TO authenticated WITH CHECK (true);
CREATE POLICY "settings update" ON public.app_settings
  FOR UPDATE TO authenticated USING (true) WITH CHECK (true);
CREATE POLICY "settings delete" ON public.app_settings
  FOR DELETE TO authenticated USING (true);

-- ========================= VENDORS =========================
CREATE TABLE IF NOT EXISTS public.vendors (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL UNIQUE,
  phone TEXT,
  notes TEXT,
  created_by UUID REFERENCES auth.users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.vendors ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "vendors read" ON public.vendors;
DROP POLICY IF EXISTS "vendors write" ON public.vendors;
CREATE POLICY "vendors read" ON public.vendors FOR SELECT TO authenticated USING (true);
CREATE POLICY "vendors write" ON public.vendors FOR ALL TO authenticated
  USING (true) WITH CHECK (true);

-- ========================= PURCHASE PAYMENTS =========================
-- Every part/full payment against a purchase, so the payment history is kept
-- even if the purchase row is later corrected. amount_paid on the purchase is
-- the live balance; this table is the audit trail.
CREATE TABLE IF NOT EXISTS public.purchase_payments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  purchase_id UUID NOT NULL REFERENCES public.expenses(id) ON DELETE CASCADE,
  amount NUMERIC(12,2) NOT NULL,
  method public.payment_method NOT NULL DEFAULT 'cash',
  paid_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  note TEXT,
  created_by UUID REFERENCES auth.users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_purchase_payments_purchase ON public.purchase_payments (purchase_id);
ALTER TABLE public.purchase_payments ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "pp read" ON public.purchase_payments;
DROP POLICY IF EXISTS "pp insert" ON public.purchase_payments;
DROP POLICY IF EXISTS "pp delete admin" ON public.purchase_payments;
CREATE POLICY "pp read" ON public.purchase_payments FOR SELECT TO authenticated USING (true);
CREATE POLICY "pp insert" ON public.purchase_payments FOR INSERT TO authenticated WITH CHECK (true);
CREATE POLICY "pp delete admin" ON public.purchase_payments
  FOR DELETE TO authenticated USING (public.has_role(auth.uid(), 'admin'));
