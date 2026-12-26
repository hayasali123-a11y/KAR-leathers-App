
-- =========================
-- ENUMS
-- =========================
CREATE TYPE public.app_role AS ENUM ('admin','staff');
CREATE TYPE public.token_status AS ENUM ('waiting','served','completed','cancelled');
CREATE TYPE public.stock_reason AS ENUM ('sale','purchase','damage','return','adjustment');
CREATE TYPE public.payment_method AS ENUM ('cash','card','upi','other');
CREATE TYPE public.ledger_kind AS ENUM ('sale','expense','income','purchase');

-- =========================
-- updated_at helper
-- =========================
CREATE OR REPLACE FUNCTION public.tg_set_updated_at()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN NEW.updated_at = now(); RETURN NEW; END; $$;

-- =========================
-- PROFILES
-- =========================
CREATE TABLE public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email TEXT,
  display_name TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE ON public.profiles TO authenticated;
GRANT ALL ON public.profiles TO service_role;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
CREATE POLICY "profiles self read" ON public.profiles FOR SELECT TO authenticated USING (auth.uid() = id);
CREATE POLICY "profiles self update" ON public.profiles FOR UPDATE TO authenticated USING (auth.uid() = id);
CREATE POLICY "profiles self insert" ON public.profiles FOR INSERT TO authenticated WITH CHECK (auth.uid() = id);
CREATE TRIGGER trg_profiles_updated BEFORE UPDATE ON public.profiles FOR EACH ROW EXECUTE FUNCTION public.tg_set_updated_at();

-- =========================
-- ROLES
-- =========================
CREATE TABLE public.user_roles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role public.app_role NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, role)
);
GRANT SELECT ON public.user_roles TO authenticated;
GRANT ALL ON public.user_roles TO service_role;
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.has_role(_user_id uuid, _role public.app_role)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role = _role);
$$;

CREATE OR REPLACE FUNCTION public.current_user_role()
RETURNS public.app_role LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT role FROM public.user_roles WHERE user_id = auth.uid()
  ORDER BY (role = 'admin') DESC LIMIT 1;
$$;

CREATE POLICY "roles self read" ON public.user_roles FOR SELECT TO authenticated USING (user_id = auth.uid());
CREATE POLICY "roles admin all" ON public.user_roles FOR ALL TO authenticated
  USING (public.has_role(auth.uid(),'admin')) WITH CHECK (public.has_role(auth.uid(),'admin'));

-- =========================
-- Auto-provision profile + super-admin role
-- =========================
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  INSERT INTO public.profiles (id, email, display_name)
  VALUES (NEW.id, NEW.email, COALESCE(NEW.raw_user_meta_data->>'display_name', split_part(NEW.email,'@',1)))
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END; $$;

CREATE OR REPLACE FUNCTION public.grant_super_admin()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NEW.email_confirmed_at IS NOT NULL
     AND lower(NEW.email) = 'mohamedhayasaligurdezi@gmail.com' THEN
    INSERT INTO public.user_roles (user_id, role) VALUES (NEW.id, 'admin')
    ON CONFLICT (user_id, role) DO NOTHING;
  ELSIF lower(NEW.email) <> 'mohamedhayasaligurdezi@gmail.com' THEN
    -- default: staff role
    INSERT INTO public.user_roles (user_id, role) VALUES (NEW.id, 'staff')
    ON CONFLICT (user_id, role) DO NOTHING;
  END IF;
  RETURN NEW;
END; $$;

CREATE TRIGGER on_auth_user_created
AFTER INSERT ON auth.users FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

CREATE TRIGGER on_auth_user_created_role
AFTER INSERT ON auth.users FOR EACH ROW EXECUTE FUNCTION public.grant_super_admin();

CREATE TRIGGER on_auth_user_confirmed_role
AFTER UPDATE OF email_confirmed_at ON auth.users FOR EACH ROW
WHEN (OLD.email_confirmed_at IS NULL AND NEW.email_confirmed_at IS NOT NULL)
EXECUTE FUNCTION public.grant_super_admin();

-- =========================
-- CUSTOMERS
-- =========================
CREATE TABLE public.customers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  phone TEXT,
  email TEXT,
  address TEXT,
  notes TEXT,
  created_by UUID REFERENCES auth.users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX ON public.customers (phone);
CREATE INDEX ON public.customers (lower(name));
GRANT SELECT, INSERT, UPDATE, DELETE ON public.customers TO authenticated;
GRANT ALL ON public.customers TO service_role;
ALTER TABLE public.customers ENABLE ROW LEVEL SECURITY;
CREATE POLICY "customers read all auth" ON public.customers FOR SELECT TO authenticated USING (true);
CREATE POLICY "customers insert auth" ON public.customers FOR INSERT TO authenticated WITH CHECK (true);
CREATE POLICY "customers update auth" ON public.customers FOR UPDATE TO authenticated USING (true);
CREATE POLICY "customers delete admin" ON public.customers FOR DELETE TO authenticated USING (public.has_role(auth.uid(),'admin'));
CREATE TRIGGER trg_customers_updated BEFORE UPDATE ON public.customers FOR EACH ROW EXECUTE FUNCTION public.tg_set_updated_at();

-- =========================
-- INVENTORY
-- =========================
CREATE TABLE public.inventory_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  sku TEXT UNIQUE,
  category TEXT,
  quantity NUMERIC(12,2) NOT NULL DEFAULT 0,
  unit_price NUMERIC(12,2) NOT NULL DEFAULT 0,
  cost_price NUMERIC(12,2) NOT NULL DEFAULT 0,
  reorder_level NUMERIC(12,2) NOT NULL DEFAULT 0,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.inventory_items TO authenticated;
GRANT ALL ON public.inventory_items TO service_role;
ALTER TABLE public.inventory_items ENABLE ROW LEVEL SECURITY;
CREATE POLICY "inv read" ON public.inventory_items FOR SELECT TO authenticated USING (true);
CREATE POLICY "inv insert" ON public.inventory_items FOR INSERT TO authenticated WITH CHECK (true);
CREATE POLICY "inv update" ON public.inventory_items FOR UPDATE TO authenticated USING (true);
CREATE POLICY "inv delete admin" ON public.inventory_items FOR DELETE TO authenticated USING (public.has_role(auth.uid(),'admin'));
CREATE TRIGGER trg_inv_updated BEFORE UPDATE ON public.inventory_items FOR EACH ROW EXECUTE FUNCTION public.tg_set_updated_at();

CREATE TABLE public.stock_movements (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  item_id UUID NOT NULL REFERENCES public.inventory_items(id) ON DELETE CASCADE,
  change NUMERIC(12,2) NOT NULL,
  reason public.stock_reason NOT NULL,
  note TEXT,
  created_by UUID REFERENCES auth.users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX ON public.stock_movements (item_id, created_at DESC);
GRANT SELECT, INSERT ON public.stock_movements TO authenticated;
GRANT ALL ON public.stock_movements TO service_role;
ALTER TABLE public.stock_movements ENABLE ROW LEVEL SECURITY;
CREATE POLICY "stock read" ON public.stock_movements FOR SELECT TO authenticated USING (true);
CREATE POLICY "stock insert" ON public.stock_movements FOR INSERT TO authenticated WITH CHECK (true);
CREATE POLICY "stock delete admin" ON public.stock_movements FOR DELETE TO authenticated USING (public.has_role(auth.uid(),'admin'));

-- Auto-apply stock change to item quantity
CREATE OR REPLACE FUNCTION public.apply_stock_movement()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  UPDATE public.inventory_items SET quantity = quantity + NEW.change WHERE id = NEW.item_id;
  RETURN NEW;
END; $$;
CREATE TRIGGER trg_apply_stock AFTER INSERT ON public.stock_movements
FOR EACH ROW EXECUTE FUNCTION public.apply_stock_movement();

-- =========================
-- TOKENS (daily sequential)
-- =========================
CREATE TABLE public.token_counters (
  day DATE PRIMARY KEY,
  last_no INT NOT NULL DEFAULT 0
);
GRANT SELECT ON public.token_counters TO authenticated;
GRANT ALL ON public.token_counters TO service_role;
ALTER TABLE public.token_counters ENABLE ROW LEVEL SECURITY;
CREATE POLICY "counter read" ON public.token_counters FOR SELECT TO authenticated USING (true);

CREATE TABLE public.tokens (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  token_no TEXT NOT NULL,
  day DATE NOT NULL DEFAULT (now() AT TIME ZONE 'UTC')::date,
  seq INT NOT NULL,
  customer_id UUID REFERENCES public.customers(id) ON DELETE SET NULL,
  customer_name TEXT,
  customer_phone TEXT,
  service TEXT,
  amount NUMERIC(12,2) NOT NULL DEFAULT 0,
  status public.token_status NOT NULL DEFAULT 'waiting',
  created_by UUID REFERENCES auth.users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (day, seq)
);
CREATE INDEX ON public.tokens (day, seq);
CREATE INDEX ON public.tokens (status);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.tokens TO authenticated;
GRANT ALL ON public.tokens TO service_role;
ALTER TABLE public.tokens ENABLE ROW LEVEL SECURITY;
CREATE POLICY "tokens read" ON public.tokens FOR SELECT TO authenticated USING (true);
CREATE POLICY "tokens insert" ON public.tokens FOR INSERT TO authenticated WITH CHECK (true);
CREATE POLICY "tokens update" ON public.tokens FOR UPDATE TO authenticated USING (true);
CREATE POLICY "tokens delete admin" ON public.tokens FOR DELETE TO authenticated USING (public.has_role(auth.uid(),'admin'));
CREATE TRIGGER trg_tokens_updated BEFORE UPDATE ON public.tokens FOR EACH ROW EXECUTE FUNCTION public.tg_set_updated_at();

-- RPC that reserves the next number and inserts the token in one shot
CREATE OR REPLACE FUNCTION public.create_token(
  _customer_id UUID,
  _customer_name TEXT,
  _customer_phone TEXT,
  _service TEXT,
  _amount NUMERIC
) RETURNS public.tokens LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  _day DATE := (now() AT TIME ZONE 'UTC')::date;
  _next INT;
  _tok public.tokens;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'not authenticated'; END IF;
  INSERT INTO public.token_counters (day, last_no) VALUES (_day, 1)
  ON CONFLICT (day) DO UPDATE SET last_no = public.token_counters.last_no + 1
  RETURNING last_no INTO _next;

  INSERT INTO public.tokens (token_no, day, seq, customer_id, customer_name, customer_phone, service, amount, created_by)
  VALUES ('T-' || lpad(_next::text, 4, '0'), _day, _next, _customer_id, _customer_name, _customer_phone, _service, COALESCE(_amount,0), auth.uid())
  RETURNING * INTO _tok;
  RETURN _tok;
END; $$;
GRANT EXECUTE ON FUNCTION public.create_token(UUID,TEXT,TEXT,TEXT,NUMERIC) TO authenticated;

-- =========================
-- SALES
-- =========================
CREATE TABLE public.sales (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  customer_id UUID REFERENCES public.customers(id) ON DELETE SET NULL,
  customer_name TEXT,
  subtotal NUMERIC(12,2) NOT NULL DEFAULT 0,
  discount NUMERIC(12,2) NOT NULL DEFAULT 0,
  total NUMERIC(12,2) NOT NULL DEFAULT 0,
  payment_method public.payment_method NOT NULL DEFAULT 'cash',
  token_id UUID REFERENCES public.tokens(id) ON DELETE SET NULL,
  note TEXT,
  created_by UUID REFERENCES auth.users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX ON public.sales (created_at DESC);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.sales TO authenticated;
GRANT ALL ON public.sales TO service_role;
ALTER TABLE public.sales ENABLE ROW LEVEL SECURITY;
CREATE POLICY "sales read" ON public.sales FOR SELECT TO authenticated USING (true);
CREATE POLICY "sales insert" ON public.sales FOR INSERT TO authenticated WITH CHECK (true);
CREATE POLICY "sales update admin" ON public.sales FOR UPDATE TO authenticated USING (public.has_role(auth.uid(),'admin'));
CREATE POLICY "sales delete admin" ON public.sales FOR DELETE TO authenticated USING (public.has_role(auth.uid(),'admin'));

CREATE TABLE public.sale_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  sale_id UUID NOT NULL REFERENCES public.sales(id) ON DELETE CASCADE,
  item_id UUID REFERENCES public.inventory_items(id) ON DELETE SET NULL,
  name TEXT NOT NULL,
  quantity NUMERIC(12,2) NOT NULL,
  unit_price NUMERIC(12,2) NOT NULL,
  line_total NUMERIC(12,2) NOT NULL
);
CREATE INDEX ON public.sale_items (sale_id);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.sale_items TO authenticated;
GRANT ALL ON public.sale_items TO service_role;
ALTER TABLE public.sale_items ENABLE ROW LEVEL SECURITY;
CREATE POLICY "sale_items read" ON public.sale_items FOR SELECT TO authenticated USING (true);
CREATE POLICY "sale_items insert" ON public.sale_items FOR INSERT TO authenticated WITH CHECK (true);
CREATE POLICY "sale_items delete admin" ON public.sale_items FOR DELETE TO authenticated USING (public.has_role(auth.uid(),'admin'));

-- After sale_items insert, decrement stock (sale = negative movement)
CREATE OR REPLACE FUNCTION public.apply_sale_item_stock()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.item_id IS NOT NULL THEN
    INSERT INTO public.stock_movements (item_id, change, reason, note, created_by)
    VALUES (NEW.item_id, -NEW.quantity, 'sale', 'sale ' || NEW.sale_id::text, auth.uid());
  END IF;
  RETURN NEW;
END; $$;
CREATE TRIGGER trg_sale_item_stock AFTER INSERT ON public.sale_items
FOR EACH ROW EXECUTE FUNCTION public.apply_sale_item_stock();

-- =========================
-- EXPENSES / INCOME (manual ledger entries)
-- =========================
CREATE TABLE public.expenses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  kind public.ledger_kind NOT NULL DEFAULT 'expense',
  description TEXT NOT NULL,
  amount NUMERIC(12,2) NOT NULL,
  payment_method public.payment_method NOT NULL DEFAULT 'cash',
  entry_date DATE NOT NULL DEFAULT (now() AT TIME ZONE 'UTC')::date,
  created_by UUID REFERENCES auth.users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX ON public.expenses (entry_date);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.expenses TO authenticated;
GRANT ALL ON public.expenses TO service_role;
ALTER TABLE public.expenses ENABLE ROW LEVEL SECURITY;
CREATE POLICY "exp admin all" ON public.expenses FOR ALL TO authenticated
  USING (public.has_role(auth.uid(),'admin')) WITH CHECK (public.has_role(auth.uid(),'admin'));

-- =========================
-- DAY CLOSE
-- =========================
CREATE TABLE public.day_closes (
  day DATE PRIMARY KEY,
  total_sales NUMERIC(12,2) NOT NULL DEFAULT 0,
  total_expenses NUMERIC(12,2) NOT NULL DEFAULT 0,
  cash_total NUMERIC(12,2) NOT NULL DEFAULT 0,
  digital_total NUMERIC(12,2) NOT NULL DEFAULT 0,
  net_total NUMERIC(12,2) NOT NULL DEFAULT 0,
  closed_by UUID REFERENCES auth.users(id),
  closed_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  note TEXT
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.day_closes TO authenticated;
GRANT ALL ON public.day_closes TO service_role;
ALTER TABLE public.day_closes ENABLE ROW LEVEL SECURITY;
CREATE POLICY "dayclose admin all" ON public.day_closes FOR ALL TO authenticated
  USING (public.has_role(auth.uid(),'admin')) WITH CHECK (public.has_role(auth.uid(),'admin'));

-- =========================
-- REALTIME
-- =========================
ALTER PUBLICATION supabase_realtime ADD TABLE public.tokens;
ALTER PUBLICATION supabase_realtime ADD TABLE public.sales;
ALTER PUBLICATION supabase_realtime ADD TABLE public.expenses;
ALTER PUBLICATION supabase_realtime ADD TABLE public.inventory_items;
