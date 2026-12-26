/**
 * Applies the pending migrations to the live Supabase project via the
 * Management API SQL endpoint, then verifies the resulting schema through
 * PostgREST.
 *
 * Requires SUPABASE_ACCESS_TOKEN in the environment (Supabase → Account →
 * Access Tokens). Read-only keys cannot run DDL, so this cannot work with
 * the publishable key alone.
 */
const PROJECT_ID = process.env.SUPABASE_PROJECT_ID ?? "mmvfzofwgcrilyirzwsi";
const token = process.env.SUPABASE_ACCESS_TOKEN;
if (!token) {
  console.error("MISSING: SUPABASE_ACCESS_TOKEN is not set — cannot run DDL.");
  process.exit(2);
}

const migrations = [
  "supabase/migrations/20260922090000_purchase_payment_and_denominations.sql",
  "supabase/migrations/20260923090000_day_close_bank_total.sql",
  "supabase/migrations/20260923100000_purchase_partial_payments.sql",
  "supabase/migrations/20260924100000_bank_method_and_expenses_rls.sql",
  "supabase/migrations/20260924110000_complete_staff_permissions.sql",
  "supabase/migrations/20260924110500_purchase_columns_backfill.sql",
  "supabase/migrations/20260924120000_purchase_and_reconciliation_hardening.sql",
  "supabase/migrations/20260924130000_customer_ledger_income.sql",
  "supabase/migrations/20260924140000_day_close_carry_forward.sql",
  "supabase/migrations/20261221090000_pos_credit_sales.sql",
];

for (const file of migrations) {
  const sql = await Bun.file(file).text();
  const res = await fetch(`https://api.supabase.com/v1/projects/${PROJECT_ID}/database/query`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify({ query: sql }),
  });
  const body = await res.text();
  console.log(`APPLY ${file} -> HTTP ${res.status}${body ? `\n${body.slice(0, 500)}` : ""}`);
  if (!res.ok) process.exit(1);
}

// --- verification through the data API (works with the publishable key) ---
const key = process.env.SUPABASE_PUBLISHABLE_KEY;
const headers = { apikey: key, Authorization: `Bearer ${key}` };
const checks: Array<[string, string]> = [
  ["day_closes.opening_balance", "day_closes?select=opening_balance,closing_balance&limit=1"],
  ["day_closes.bank_total", "day_closes?select=bank_total,denominations&limit=1"],
  ["expenses.customer_id", "expenses?select=customer_id,customer_name&limit=1"],
  ["expenses.payment_status", "expenses?select=payment_status,paid_at,amount_paid,received&limit=1"],
  ["sales.payment_status", "sales?select=payment_status,amount_paid,paid_at&limit=1"],
  ["sale_payments", "sale_payments?select=id,amount,method&limit=1"],
];
let ok = true;
for (const [label, path] of checks) {
  const res = await fetch(`${process.env.SUPABASE_URL}/rest/v1/${path}`, { headers });
  const body = await res.text();
  const applied = res.ok;
  console.log(`VERIFY ${label} -> HTTP ${res.status} ${applied ? "EXISTS" : body.slice(0, 160)}`);
  if (!applied) ok = false;
}
console.log(ok ? "\nAll migrations applied and schema verified" : "\nSchema verification FAILED");
process.exit(ok ? 0 : 1);
