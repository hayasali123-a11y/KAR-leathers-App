DROP POLICY IF EXISTS "tokens delete admin" ON public.tokens;
CREATE POLICY "tokens delete auth" ON public.tokens FOR DELETE TO authenticated USING (true);

DROP POLICY IF EXISTS "customers delete admin" ON public.customers;
CREATE POLICY "customers delete auth" ON public.customers FOR DELETE TO authenticated USING (true);

DROP POLICY IF EXISTS "inv delete admin" ON public.inventory_items;
CREATE POLICY "inv delete auth" ON public.inventory_items FOR DELETE TO authenticated USING (true);

DROP POLICY IF EXISTS "sales delete admin" ON public.sales;
CREATE POLICY "sales delete auth" ON public.sales FOR DELETE TO authenticated USING (true);
DROP POLICY IF EXISTS "sales update admin" ON public.sales;
CREATE POLICY "sales update auth" ON public.sales FOR UPDATE TO authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "sale_items delete admin" ON public.sale_items;
CREATE POLICY "sale_items delete auth" ON public.sale_items FOR DELETE TO authenticated USING (true);

DROP POLICY IF EXISTS "stock delete admin" ON public.stock_movements;
CREATE POLICY "stock delete auth" ON public.stock_movements FOR DELETE TO authenticated USING (true);

DROP POLICY IF EXISTS "exp admin all" ON public.expenses;
CREATE POLICY "exp select auth" ON public.expenses FOR SELECT TO authenticated USING (true);
CREATE POLICY "exp insert auth" ON public.expenses FOR INSERT TO authenticated WITH CHECK (true);
CREATE POLICY "exp update auth" ON public.expenses FOR UPDATE TO authenticated USING (true) WITH CHECK (true);
CREATE POLICY "exp delete auth" ON public.expenses FOR DELETE TO authenticated USING (true);