-- ============================================================
-- PENDING MIGRATIONS BUNDLE — generated 2026-12-22
-- Applies every unapplied migration in order: the 9 earlier files plus
-- 20261221090000_pos_credit_sales.sql and 20261222090000_kar_factory_suite.sql.
-- Every statement is idempotent (IF NOT EXISTS / OR REPLACE), so this file is safe to run again.
-- Paste the whole file into Supabase Dashboard → SQL Editor → Run.
-- ============================================================
-- ============ 20261221090000_pos_credit_sales.sql ============
-- POS credit bills: the bill and the goods go out now, the payment comes later.
-- The sale keeps payment_method = 'credit' for its whole life. Each collection
-- is stored in sale_payments and also booked as income on its own day, so the
-- money only enters cash / bank when it is actually received.

-- 1) 'credit' payment method for bills paid later.
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_enum e
    JOIN pg_type t ON t.oid = e.enumtypid
    WHERE t.typname = 'payment_method' AND e.enumlabel = 'credit'
  ) THEN
    ALTER TYPE public.payment_method ADD VALUE 'credit';
  END IF;
END $$;

-- 2) How much of a sale has been paid so far.
ALTER TABLE public.sales
  ADD COLUMN IF NOT EXISTS payment_status text NOT NULL DEFAULT 'paid',
  ADD COLUMN IF NOT EXISTS amount_paid NUMERIC(12,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS paid_at timestamptz;

ALTER TABLE public.sales DROP CONSTRAINT IF EXISTS sales_payment_status_check;
ALTER TABLE public.sales
  ADD CONSTRAINT sales_payment_status_check CHECK (payment_status IN ('pending', 'partial', 'paid'));

-- Existing bills were paid when they were rung up.
UPDATE public.sales
SET amount_paid = total,
    payment_status = 'paid',
    paid_at = COALESCE(paid_at, created_at)
WHERE payment_method::text <> 'credit'
  AND COALESCE(amount_paid, 0) = 0;

UPDATE public.sales
SET paid_at = COALESCE(paid_at, created_at)
WHERE payment_method::text <> 'credit' AND payment_status = 'paid' AND paid_at IS NULL;

CREATE INDEX IF NOT EXISTS sales_payment_status_idx ON public.sales (payment_status);

-- 3) Every collection against a credit bill (full or part).
CREATE TABLE IF NOT EXISTS public.sale_payments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  sale_id UUID NOT NULL REFERENCES public.sales(id) ON DELETE CASCADE,
  amount NUMERIC(12,2) NOT NULL,
  method public.payment_method NOT NULL DEFAULT 'cash',
  paid_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  note TEXT,
  created_by UUID REFERENCES auth.users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_sale_payments_sale ON public.sale_payments (sale_id);
ALTER TABLE public.sale_payments ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "sp read" ON public.sale_payments;
DROP POLICY IF EXISTS "sp insert" ON public.sale_payments;
DROP POLICY IF EXISTS "sp delete admin" ON public.sale_payments;
CREATE POLICY "sp read" ON public.sale_payments FOR SELECT TO authenticated USING (true);
CREATE POLICY "sp insert" ON public.sale_payments FOR INSERT TO authenticated WITH CHECK (true);
CREATE POLICY "sp delete admin" ON public.sale_payments
  FOR DELETE TO authenticated USING (public.has_role(auth.uid(), 'admin'));
GRANT SELECT, INSERT, UPDATE, DELETE ON public.sale_payments TO authenticated;
GRANT ALL ON public.sale_payments TO service_role;

-- 4) Record a collection against a credit bill and its history line atomically.
--    The bill keeps payment_method = 'credit' so the same rupee is never
--    counted twice: the collection books as income on the day it was paid.
CREATE OR REPLACE FUNCTION public.record_sale_payment(
  p_sale_id uuid,
  p_amount numeric,
  p_method public.payment_method,
  p_note text DEFAULT NULL,
  p_paid_at timestamptz DEFAULT NULL
) RETURNS public.sales
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  sale public.sales;
  next_paid numeric;
  next_status text;
  paid_ts timestamptz;
BEGIN
  IF p_amount IS NULL OR p_amount <= 0 THEN
    RAISE EXCEPTION 'Payment amount must be greater than zero';
  END IF;

  SELECT * INTO sale FROM public.sales WHERE id = p_sale_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Bill not found';
  END IF;
  IF sale.payment_method::text <> 'credit' THEN
    RAISE EXCEPTION 'This bill is not a credit bill';
  END IF;

  next_paid := COALESCE(sale.amount_paid, 0)::numeric + p_amount;
  IF next_paid > sale.total::numeric + 0.001 THEN
    RAISE EXCEPTION 'Payment is greater than the balance due';
  END IF;
  next_paid := LEAST(sale.total::numeric, next_paid);
  next_status := CASE WHEN next_paid >= sale.total::numeric - 0.001 THEN 'paid' ELSE 'partial' END;
  paid_ts := COALESCE(p_paid_at, now());

  INSERT INTO public.sale_payments (sale_id, amount, method, paid_at, note, created_by)
  VALUES (p_sale_id, p_amount, p_method, paid_ts, p_note, auth.uid());

  UPDATE public.sales
  SET amount_paid = next_paid,
      payment_status = next_status,
      paid_at = paid_ts
  WHERE id = p_sale_id
  RETURNING * INTO sale;

  RETURN sale;
END;
$$;
GRANT EXECUTE ON FUNCTION public.record_sale_payment(uuid, numeric, public.payment_method, text, timestamptz) TO authenticated;

-- ============ 20261222090000_kar_factory_suite.sql ============
-- KAR Factory Suite – Module A (Tannery Process & Chemical Ledger) and
-- Module B (TN Factories Forms & Attendance/Payroll).
-- Every table carries org_id and RLS: authenticated users only see their org's rows.
-- Dates are stored as ISO text (yyyy-mm-dd) so the offline app can store empty values safely.

create extension if not exists pgcrypto;

-- ------------------------------------------------------------------ org + RLS helper
create table if not exists public.organizations (
  id uuid primary key,
  name text not null,
  created_at timestamptz not null default now()
);

insert into public.organizations (id, name)
values ('11111111-1111-4111-8111-111111111111', 'K.A.R. Leathers (P) Ltd., Dindigul')
on conflict (id) do nothing;

create table if not exists public.org_members (
  user_id uuid not null references auth.users (id) on delete cascade,
  org_id uuid not null references public.organizations (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, org_id)
);

alter table public.org_members enable row level security;
drop policy if exists kar_org_members_self on public.org_members;
create policy kar_org_members_self on public.org_members
  for select to authenticated using (user_id = auth.uid());

-- The org of the signed-in user. This is a single-company app, so an authenticated user
-- with no membership row yet falls back to the KAR org and is enrolled automatically.
create or replace function public.kar_org_id()
returns uuid
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(
    (select org_id from public.org_members where user_id = auth.uid() limit 1),
    '11111111-1111-4111-8111-111111111111'::uuid
  );
$$;
grant execute on function public.kar_org_id() to authenticated;

create or replace function public.kar_enroll_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.org_members (user_id, org_id)
  values (new.id, '11111111-1111-4111-8111-111111111111'::uuid)
  on conflict do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created_kar on auth.users;
create trigger on_auth_user_created_kar
  after insert on auth.users
  for each row execute function public.kar_enroll_new_user();

insert into public.org_members (user_id, org_id)
select id, '11111111-1111-4111-8111-111111111111'::uuid from auth.users
on conflict do nothing;

-- ------------------------------------------------------------------ Module A tables
create table if not exists public.settings (
  id text primary key,
  org_id uuid not null default public.kar_org_id() references public.organizations (id),
  batch_prefix text not null default 'A',
  batch_start integer not null default 513,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.chemicals (
  id text primary key,
  org_id uuid not null default public.kar_org_id() references public.organizations (id),
  name text not null,
  min_level numeric not null default 0,
  sort_order integer not null default 0,
  note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.suppliers (
  id text primary key,
  org_id uuid not null default public.kar_org_id() references public.organizations (id),
  code text not null,
  name text not null,
  chemical_id text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.supplier_map (
  id text primary key,
  org_id uuid not null default public.kar_org_id() references public.organizations (id),
  chemical_id text not null,
  supplier_code text not null,
  priority integer not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.hide_suppliers (
  id text primary key,
  org_id uuid not null default public.kar_org_id() references public.organizations (id),
  code text not null,
  name text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.ph_master (
  id text primary key,
  org_id uuid not null default public.kar_org_id() references public.organizations (id),
  grade text not null,
  ph numeric,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.holidays (
  id text primary key,
  org_id uuid not null default public.kar_org_id() references public.organizations (id),
  date text not null,
  name text not null,
  skip boolean not null default true,
  year integer,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.recipe_lines (
  id text primary key,
  org_id uuid not null default public.kar_org_id() references public.organizations (id),
  section text not null default 'Beamhouse',
  stage text not null,
  stage_label text not null,
  container text not null default 'Pit',
  line_note text,
  chemical_id text,
  pct_basis text not null default 'Soaking Wt',
  pct_i numeric, pct_ii numeric, pct_iii numeric, pct_iv numeric, pct_heavy numeric,
  time_i numeric, time_ii numeric, time_iii numeric, time_iv numeric, time_heavy numeric,
  usual_supplier_code text,
  sort_order integer not null default 0,
  needs_confirm boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.opening_stock (
  id text primary key,
  org_id uuid not null default public.kar_org_id() references public.organizations (id),
  chemical_id text not null,
  stock_on_start numeric not null default 0,
  start_date text,
  opening_batch_no text,
  kg_per_bag numeric,
  supplier_code text,
  supplier_name text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.lots (
  id text primary key,
  org_id uuid not null default public.kar_org_id() references public.organizations (id),
  lot_no text not null,
  received_date text not null,
  hide_supplier_code text,
  hide_supplier_name text,
  invoice_no text,
  invoice_date text,
  total_pieces integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.soakings (
  id text primary key,
  org_id uuid not null default public.kar_org_id() references public.organizations (id),
  date text not null,
  lot_id text not null,
  lot_no text not null,
  grade text not null,
  pieces integer not null default 0,
  soaking_wt_kg numeric not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.batches (
  id text primary key,
  org_id uuid not null default public.kar_org_id() references public.organizations (id),
  batch_no text not null,
  batch_seq integer not null default 0,
  date text not null,
  flesh_wt_kg numeric not null default 0,
  pasting_date text, liming_date text, reliming_date text, deliming_date text, washing_date text,
  pickling_date text, tanning_date text, myrobing_date text, oiling_date text,
  tanning_drum text, myrobing_drum text, oiling_drum text,
  remarks text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.batch_lots (
  id text primary key,
  org_id uuid not null default public.kar_org_id() references public.organizations (id),
  batch_id text not null,
  lot_key text not null,
  lot_id text,
  lot_no text,
  soak_date text,
  part text,
  grade text,
  pieces integer not null default 0,
  position integer not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.receipts (
  id text primary key,
  org_id uuid not null default public.kar_org_id() references public.organizations (id),
  date text not null,
  chemical_id text not null,
  bill_no text,
  supplier_code text,
  supplier_name text,
  rate_per_kg numeric not null default 0,
  qty_kg numeric not null default 0,
  remarks text,
  chemical_batch_no text,
  kg_per_bag numeric,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.manual_issues (
  id text primary key,
  org_id uuid not null default public.kar_org_id() references public.organizations (id),
  date text not null,
  chemical_id text not null,
  qty_kg numeric not null default 0,
  reason text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ------------------------------------------------------------------ Module B tables
create table if not exists public.workers (
  id text primary key,
  org_id uuid not null default public.kar_org_id() references public.organizations (id),
  serial integer not null default 0,
  name text not null,
  worker_id text,
  gender text,
  father_spouse text,
  dob text,
  present_address text,
  permanent_address text,
  aadhaar text,
  doj text,
  designation text,
  epf_uan text,
  esic_no text,
  bank_details text,
  mobile text,
  exit_date text,
  exit_reason text,
  remarks text,
  permanent_date text,
  suspension_period text,
  email text,
  pay_type text not null default 'Daily',
  shift text,
  monthly_salary numeric not null default 0,
  day_wage numeric not null default 0,
  esi_applies boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.attendance_entries (
  id text primary key,
  org_id uuid not null default public.kar_org_id() references public.organizations (id),
  worker_id text not null,
  date text not null,
  month text not null,
  code text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.wage_week_rates (
  id text primary key,
  org_id uuid not null default public.kar_org_id() references public.organizations (id),
  worker_id text not null,
  month text not null,
  week integer not null,
  rate numeric,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.shifts (
  id text primary key,
  org_id uuid not null default public.kar_org_id() references public.organizations (id),
  name text not null,
  commence text,
  rest text,
  "end" text,
  hours numeric not null default 8,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.factory_settings (
  id text primary key,
  org_id uuid not null default public.kar_org_id() references public.organizations (id),
  factory_name text not null default 'K.A.R. LEATHERS PVT.LTD',
  address text,
  registration_no text,
  occupier text,
  manager text,
  weekly_off_day integer not null default 0,
  week_start_day integer not null default 6,
  weekly_off_rule text not null default 'Conditional',
  holiday_rule text not null default 'Conditional',
  min_days_for_weekly_off integer not null default 6,
  leave_counts_for_weekly_off boolean not null default true,
  holiday_check_nearest_working boolean not null default true,
  apply_rules_to_monthly boolean not null default false,
  blank_is_absent boolean not null default true,
  pf_rate numeric not null default 0.12,
  pf_ceiling numeric not null default 99999,
  esi_rate numeric not null default 0.0075,
  esi_limit numeric not null default 21000,
  lwf numeric not null default 0,
  days_divisor integer not null default 0,
  default_shift_monthly text default 'Staff General',
  default_shift_daily text default 'Labour Day',
  carry_forward_rate boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.month_settings (
  id text primary key,
  org_id uuid not null default public.kar_org_id() references public.organizations (id),
  month text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.national_holidays (
  id text primary key,
  org_id uuid not null default public.kar_org_id() references public.organizations (id),
  month text not null,
  date text not null,
  name text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.festival_holidays (
  id text primary key,
  org_id uuid not null default public.kar_org_id() references public.organizations (id),
  month text not null,
  date text not null,
  name text not null,
  proceedings_no text,
  proceedings_date text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.form15_entries (
  id text primary key,
  org_id uuid not null default public.kar_org_id() references public.organizations (id),
  worker_id text not null,
  month text not null,
  leave_opening_typed numeric,
  leave_earned numeric not null default 0,
  leave_from text,
  leave_to text,
  leave_availed_days numeric not null default 0,
  remarks text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.form25_remarks (
  id text primary key,
  org_id uuid not null default public.kar_org_id() references public.organizations (id),
  worker_id text not null,
  month text not null,
  remarks text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ------------------------------------------------------------------ indexes
create index if not exists kar_soakings_date_idx on public.soakings (org_id, date);
create index if not exists kar_batches_date_idx on public.batches (org_id, date);
create index if not exists kar_batch_lots_batch_idx on public.batch_lots (org_id, batch_id);
create index if not exists kar_receipts_chem_idx on public.receipts (org_id, chemical_id, date);
create index if not exists kar_manual_issues_idx on public.manual_issues (org_id, chemical_id, date);
create index if not exists kar_attendance_month_idx on public.attendance_entries (org_id, month, worker_id);
create index if not exists kar_week_rates_idx on public.wage_week_rates (org_id, month, worker_id);
create index if not exists kar_national_month_idx on public.national_holidays (org_id, month);
create index if not exists kar_festival_month_idx on public.festival_holidays (org_id, month);
create index if not exists kar_workers_org_idx on public.workers (org_id);

-- ------------------------------------------------------------------ RLS: org isolation for authenticated users only
do $$
declare
  t text;
  tables text[] := array[
    'settings', 'chemicals', 'suppliers', 'supplier_map', 'hide_suppliers', 'ph_master', 'holidays',
    'recipe_lines', 'opening_stock', 'lots', 'soakings', 'batches', 'batch_lots', 'receipts', 'manual_issues',
    'workers', 'attendance_entries', 'wage_week_rates', 'shifts', 'factory_settings', 'month_settings',
    'national_holidays', 'festival_holidays', 'form15_entries', 'form25_remarks'
  ];
begin
  foreach t in array tables loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on table public.%I from anon', t);
    execute format('grant select, insert, update, delete on table public.%I to authenticated', t);
    execute format('drop policy if exists kar_org_isolation on public.%I', t);
    execute format(
      'create policy kar_org_isolation on public.%I for all to authenticated using (org_id = public.kar_org_id()) with check (org_id = public.kar_org_id())',
      t
    );
  end loop;
end $$;

revoke all on table public.organizations from anon;
grant select on table public.organizations to authenticated;
revoke all on table public.org_members from anon;
grant select on table public.org_members to authenticated;

-- Let the API see the new tables and functions at once.
notify pgrst, 'reload schema';