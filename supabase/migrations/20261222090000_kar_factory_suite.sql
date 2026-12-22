-- KAR Factory Suite – Module A (Tannery Process & Chemical Ledger) and
-- Module B (TN Factories Forms & Attendance/Payroll).
-- Every table carries org_id and RLS: authenticated users only see their org's rows.
-- Dates are stored as ISO text (yyyy-mm-dd) so the offline app can store empty values safely.

create extension if not exists pgcrypto;
