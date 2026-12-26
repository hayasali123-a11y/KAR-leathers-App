/**
 * Double-entry check: legacy service bills (Consulting / Water bottle rung up
 * in POS before the Tokens tab existed) must be counted exactly once — as
 * virtual tokens — with any non-service remainder of a mixed bill kept as a
 * discounted sale. Verifies the exact totals each screen (Dashboard, Ledger,
 * day close) derives from these helpers.
 */
import { salesFullyCoveredByTokens } from "@/lib/legacy-token-sales";
import { isTokenServiceName } from "@/lib/rates";

let pass = 0;
let fail = 0;
const ok = (cond: boolean, name: string) => {
  if (cond) { pass++; console.log(`  ok  ${name}`); }
  else { fail++; console.log(`FAIL  ${name}`); }
};
const r2 = (n: number) => Math.round(n * 100) / 100;

type Sale = { id: string; total: number; subtotal?: number; discount?: number };

// ---------- 1. pure service bill: vanishes, token side carries it ----------
{
  const sales: Sale[] = [{ id: "s1", total: 100 }];
  const virtuals = [{ sale_id: "s1", amount: 100 }];
  const kept = salesFullyCoveredByTokens(sales, virtuals);
  ok(kept.length === 0, "pure service bill is not counted as a sale");
  const salesMoney = kept.reduce((a, s) => a + s.total, 0);
  const tokenMoney = virtuals.reduce((a, v) => a + v.amount, 0);
  ok(salesMoney + tokenMoney === 100, `counted once: 0 sale + 100 token = 100 (got ${salesMoney + tokenMoney})`);
}

// ---------- 2. mixed bill: remainder kept with prorated discount ----------
{
  // 100 consulting + 400 medicines, 50 discount → customer paid 450.
  const sales: Sale[] = [{ id: "s2", total: 450, subtotal: 500, discount: 50 }];
  const virtuals = [{ sale_id: "s2", amount: 100 }];
  const kept = salesFullyCoveredByTokens(sales, virtuals);
  const salesMoney = kept.reduce((a, s) => a + s.total, 0);
  const tokenMoney = virtuals.reduce((a, v) => a + v.amount, 0);
  ok(kept.length === 1, "mixed bill keeps one remainder sale");
  ok(r2(salesMoney + tokenMoney) === 450, `token + remainder = paid total: 100 + ${salesMoney} = ${r2(salesMoney + tokenMoney)} (want 450)`);
  ok(kept[0]!.subtotal - kept[0]!.discount === kept[0]!.total, `remainder is internally consistent: ${kept[0]!.subtotal} − ${kept[0]!.discount} = ${kept[0]!.total}`);
  ok(kept[0]!.subtotal === 400, `non-service subtotal = gross − service lines: ${kept[0]!.subtotal} (want 400)`);
  ok(kept[0]!.discount === 50, `bill's real discount kept: ${kept[0]!.discount} (want 50)`);
}

// ---------- 3. discounted pure bill: dropped, never counted twice ----------
{
  const sales: Sale[] = [{ id: "s3", total: 90, subtotal: 100, discount: 10 }];
  const virtuals = [{ sale_id: "s3", amount: 100 }];
  const kept = salesFullyCoveredByTokens(sales, virtuals);
  ok(kept.length === 0, "discounted pure bill is not counted as a sale too");
}

// ---------- 4. untouched bills pass through ----------
{
  const sales: Sale[] = [
    { id: "s4", total: 300, discount: 0 },
    { id: "s5", total: 120, discount: 0 },
  ];
  const kept = salesFullyCoveredByTokens(sales, []);
  ok(kept.length === 2 && kept[0] === sales[0], "no virtual tokens → sales untouched");
}

// ---------- 5. one-paisa rounding remainder: still dropped ----------
{
  const sales: Sale[] = [{ id: "s6", total: 100.01 }];
  const virtuals = [{ sale_id: "s6", amount: 100 }];
  const kept = salesFullyCoveredByTokens(sales, virtuals);
  ok(kept.length === 0, "1-paisa rounding leftover does not create a ghost sale");
}

// ---------- 6. real POS items never match the token services ----------
{
  // The same matcher the POS grid and checkout use to hide/reject items.
  ok(isTokenServiceName("Water bottle"), "POS hides “Water bottle”");
  ok(isTokenServiceName("water  bottle "), "POS hides case/spacing variants");
  ok(isTokenServiceName("Consulting"), "POS hides “Consulting”");
  ok(isTokenServiceName("consulting"), "POS hides lowercase “consulting”");
  ok(!isTokenServiceName("Water bottle 500ml"), "POS keeps similar but different items");
  ok(!isTokenServiceName("Paracetamol"), "POS keeps medicines");
  ok(!isTokenServiceName(""), "empty name is not a token service");
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
