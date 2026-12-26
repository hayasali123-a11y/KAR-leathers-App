/** Read-only probe: which BASE tables exist in the real project right now? */
const url = process.env.SUPABASE_URL!;
const key = process.env.SUPABASE_PUBLISHABLE_KEY!;
const headers = { apikey: key, Authorization: `Bearer ${key}` };

// HTTP 200 = table exists (RLS may hide rows, that's fine).
// HTTP 404 / PGRST205 = the table does not exist at all.
const tables = ["tokens", "sales", "sale_items", "customers", "expenses", "day_closes", "inventory_items", "app_settings", "profiles", "vendors"];
let existing = 0;
for (const t of tables) {
  const res = await fetch(`${url}/rest/v1/${t}?select=id&limit=1`, { headers });
  const body = await res.text();
  const exists = res.ok;
  if (exists) existing++;
  console.log(`${t.padEnd(18)} -> ${exists ? "EXISTS" : `MISSING (${res.status} ${body.slice(0, 80)})`}`);
}
console.log(`\n${existing}/${tables.length} base tables exist in ${url}`);
