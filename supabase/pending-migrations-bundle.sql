-- ============================================================
-- PENDING MIGRATIONS BUNDLE — generated 2026-12-22
-- Applies every unapplied migration in order: the 9 earlier files plus
-- 20261221090000_pos_credit_sales.sql and 20261222090000_kar_factory_suite.sql.
-- Every statement is idempotent (IF NOT EXISTS / OR REPLACE), so this file is safe to run again.
-- Paste the whole file into Supabase Dashboard → SQL Editor → Run.
-- ============================================================
-- POS credit bills: the bill and the goods go out now, the payment comes later.
-- The sale keeps payment_method = 'credit' for its whole life. Each collection
-- is stored in sale_payments and also booked as income on its own day, so the
-- money only enters cash / bank when it is actually received.

-- 1) 'credit' payment method for bills paid later.
DO $$
BEGIN
