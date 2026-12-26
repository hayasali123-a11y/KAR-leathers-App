/** Read-only probe: which ledger schema objects exist in the live project? */
const url = process.env.SUPABASE_URL!;
const key = process.env.SUPABASE_PUBLISHABLE_KEY!;
const headers = { apikey: key, Authorization: `Bearer ${key}` };

// Single-column selects: PostgREST errors on the first unknown column, so one
// column per request tells us exactly which ones exist vs missing.
// HTTP 200 = exists, 400 (42703) = column missing, 404 (PGRST205) = table missing.
const checks: [string, string][] = [
  ["day_closes.opening_balance", "day_closes?select=opening_balance&limit=1"],
  ["day_closes.closing_balance", "day_closes?select=closing_balance&limit=1"],
  ["day_closes.bank_total", "day_closes?select=bank_total&limit=1"],
  ["day_closes.denominations", "day_closes?select=denominations&limit=1"],
  ["expenses.customer_id", "expenses?select=customer_id&limit=1"],
  ["expenses.customer_name", "expenses?select=customer_name&limit=1"],
  ["expenses.payment_status", "expenses?select=payment_status&limit=1"],
  ["expenses.paid_at", "expenses?select=paid_at&limit=1"],
  ["expenses.amount_paid", "expenses?select=amount_paid&limit=1"],
  ["expenses.received", "expenses?select=received&limit=1"],
  ["tokens.payment_method", "tokens?select=payment_method&limit=1"],
  ["tokens.item_id", "tokens?select=item_id&limit=1"],
  ["tokens.quantity", "tokens?select=quantity&limit=1"],
  ["vendors (table)", "vendors?select=id&limit=1"],
  ["purchase_payments (table)", "purchase_payments?select=id&limit=1"],
  ["bank_reconciliations (table)", "bank_reconciliations?select=id&limit=1"],
  ["bank_reconciliation_items (table)", "bank_reconciliation_items?select=id&limit=1"],
  ["enum payment_method 'bank'", "tokens?select=payment_method&payment_method=eq.bank&limit=1"],
];

let missing = 0;
for (const [label, path] of checks) {
  const res = await fetch(`${url}/rest/v1/${path}`, { headers });
  const body = await res.text();
  if (res.ok) {
    console.log(`${label.padEnd(36)} -> EXISTS`);
  } else {
    missing++;
    const why = res.status === 404 ? "TABLE MISSING" : `MISSING (${body.slice(0, 110)})`;
    console.log(`${label.padEnd(36)} -> ${why}`);
  }
}

// RPC existence: calling with {} is safe — the function raises "amount must be
// greater than zero" before touching data. PGRST202 means it does not exist.
const rpc = await fetch(`${url}/rest/v1/rpc/record_purchase_payment`, {
  method: "POST",
  headers: { ...headers, "Content-Type": "application/json" },
  body: "{}",
});
const rpcBody = await rpc.text();
if (rpc.status === 404) {
  missing++;
  console.log(`rpc.record_purchase_payment     -> MISSING`);
} else {
  console.log(`rpc.record_purchase_payment     -> EXISTS (${rpcBody.slice(0, 90)})`);
}

console.log(missing === 0 ? "\nSchema is fully up to date" : `\n${missing} object(s) missing`);
process.exit(0);
