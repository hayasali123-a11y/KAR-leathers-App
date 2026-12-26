// Logic checks for the split chain: cash and bank must stay separate, and each
// day must open on exactly the two figures the previous day closed with.
import { chainedDaySplits, closeSplit, type DayBalanceClose, type DayBalanceRow } from "../src/lib/day-close";

const close = (day: string, closing: number, closingCash: number, closingBank: number, net = 0): DayBalanceClose => ({
  day,
  net_total: net,
  opening_balance: 0,
  closing_balance: closing,
  denominations: { closing_cash: closingCash, closing_bank: closingBank },
});

let failed = 0;
const check = (name: string, ok: boolean) => {
  if (!ok) { console.error("FAIL", name); failed = 1; } else console.log("ok  ", name);
};
const near = (a: number, b: number) => Math.abs(a - b) < 0.005;

// 1. A closed day pins both pots, and the next day opens on exactly those.
{
  const rows: DayBalanceRow[] = [
    { day: "2026-09-02", net: 300, balance: 0, cash: 300, bank: 0 },
    { day: "2026-09-03", net: 200, balance: 0, cash: 200, bank: 0 },
  ];
  const closes = [close("2026-09-01", 1000, 1000, 0), close("2026-09-02", 2600, 1300, 1300, 300)];
  const chain = chainedDaySplits(rows, closes);
  const d2 = chain.get("2026-09-02")!;
  const d3 = chain.get("2026-09-03")!;
  check("day 2 closes with the stored split", d2.closingCash === 1300 && d2.closingBank === 1300);
  check("day 3 opens on day 2's two figures", d3.openingCash === 1300 && d3.openingBank === 1300);
  check("day 3 total is the sum of the two pots", near(d3.opening, 2600));
  check("day 3 moves only cash", d3.closingCash === 1500 && d3.closingBank === 1300);
}

// 2. A day with no close rolls its own cash / bank movements forward.
{
  const rows: DayBalanceRow[] = [
    { day: "2026-09-01", net: 500, balance: 0, cash: 100, bank: 400 },
    { day: "2026-09-02", net: -200, balance: 0, cash: -200, bank: 0 },
  ];
  const chain = chainedDaySplits(rows, []);
  const d1 = chain.get("2026-09-01")!;
  const d2 = chain.get("2026-09-02")!;
  check("day 1 splits into cash and bank", d1.closingCash === 100 && d1.closingBank === 400);
  check("day 2 opens where day 1 split", d2.openingCash === 100 && d2.openingBank === 400);
  check("day 2 cash out only hits the drawer", d2.closingCash === -100 && d2.closingBank === 400);
}

// 3. A close that stored only a bank figure leaves the rest in the drawer.
{
  const closes = [close("2026-09-01", 5000, 5000, 0), { day: "2026-09-02", net_total: 0, closing_balance: 4000, denominations: { closing_bank: 3500 } } as DayBalanceClose];
  const chain = chainedDaySplits([], closes);
  const d2 = chain.get("2026-09-02")!;
  check("only-bank close keeps the leftover as cash", d2.closingCash === 500 && d2.closingBank === 3500);
  check("the two pots still add up to the stored total", near(d2.closing, 4000));
}

// 4. A row with no cash / bank split keeps its whole net in the drawer.
{
  const chain = chainedDaySplits([{ day: "2026-09-01", net: 750, balance: 0 }], []);
  const d1 = chain.get("2026-09-01")!;
  check("unsplit rows stay in the drawer", d1.closingCash === 750 && d1.closingBank === 0);
}

// 5. Splitting a stored close never throws on a null denominations blob.
{
  const closes = [{ day: "2026-09-01", net_total: 100, closing_balance: 100, denominations: null } as DayBalanceClose];
  const chain = chainedDaySplits([], closes);
  const d1 = chain.get("2026-09-01")!;
  check("null denominations fall back to one pot", d1.closingCash === 100 && d1.closingBank === 0);
  check("closeSplit tolerates the same row", closeSplit(closes[0]).closingCash === null);
}

if (failed) process.exit(1);
console.log("all split-chain checks passed");
