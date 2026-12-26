/**
 * Verify record_purchase_payment exists by calling it with amount = 0:
 * the function's first guard raises "greater than zero" BEFORE touching any
 * data, so this is a read-only existence test. 404 PGRST202 = truly missing.
 */
const url = process.env.SUPABASE_URL!;
const key = process.env.SUPABASE_PUBLISHABLE_KEY!;
const headers = { apikey: key, Authorization: `Bearer ${key}`, "Content-Type": "application/json" };

const res = await fetch(`${url}/rest/v1/rpc/record_purchase_payment`, {
  method: "POST",
  headers,
  body: JSON.stringify({
    p_purchase_id: "00000000-0000-0000-0000-000000000000",
    p_amount: 0,
    p_method: "cash",
  }),
});
const body = await res.text();
if (res.status === 404) {
  console.log("rpc.record_purchase_payment -> MISSING (404)");
  process.exit(1);
}
console.log(`rpc.record_purchase_payment -> EXISTS (HTTP ${res.status}: ${body.slice(0, 140)})`);
