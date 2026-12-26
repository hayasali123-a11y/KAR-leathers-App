// The day book must show money on the day it moved: a purchase's part payment
// booked today appears in TODAY's row (expenses, drawer, bank sections), while
// the unpaid remainder stays uncounted until it is paid. Bills without payment
// history keep their old behaviour so nothing already closed changes.
import { entryPaidAmount, purchasePaidSplits } from "../src/lib/format";
import { bankSummaryForDay, bankSummaryForRange } from "../src/lib/ledger-bank";

let failed = 0;
const check = (name: string, ok: boolean) => {
  if (!ok) { console.error("FAIL", name); failed = 1; } else console.log("ok  ", name);
};
const near = (a: number, b: number) => Math.abs(a - b) < 0.005;
const sum = (splits: { amount: number }[]) => splits.reduce((a, s) => a + s.amount, 0);

const BILL = "2026-09-20";
const PAID1 = "2026-09-27";
const PAID2 = "2026-09-28";

const purchase = (over: Record<string, unknown> = {}) => ({
  id: "p1", kind: "purchase", description: "Herbal stock refill", amount: 1000,
  amount_paid: 400, payment_status: "partial", payment_method: "cash",
  entry_date: BILL, paid_at: null, ...over,
});

// 1. Non-purchase entries book whole on their own day.
const expense = { kind: "expense", amount: 500, entry_date: BILL, payment_method: "cash" };
check("an expense books whole on its entry day", purchasePaidSplits(expense as any).length === 1
  && purchasePaidSplits(expense as any)[0].day === BILL && near(purchasePaidSplits(expense as any)[0].amount, 500));

// 2. A pending purchase books nothing.
check("a pending purchase books nothing", purchasePaidSplits(purchase({ amount_paid: 0, payment_status: "pending" }) as any).length === 0);

// 3. Part-paid without history keeps the old rule: paid portion on the bill day.
const partial = purchase();
check("a part-paid bill without history books its paid portion on the bill day",
  purchasePaidSplits(partial as any)[0].day === BILL && near(sum(purchasePaidSplits(partial as any)), 400));

// 3b. A part payment stamps its own paid_at, so its paid portion books on the
// day the money moved — not back on the bill date. This is the fix for the
// reported "my part payment is not in today's ledger" bug.
const partialToday = purchase({ paid_at: `${PAID1}T10:00:00.000Z`, payment_method: "upi" });
const partialSplits = purchasePaidSplits(partialToday as any);
check("a part-paid bill with paid_at books its paid portion on the payment day",
  partialSplits.length === 1 && partialSplits[0].day === PAID1 && near(partialSplits[0].amount, 400) && partialSplits[0].method === "upi");

// 4. A fully paid bill books on its paid_at day.
const paidLate = purchase({ amount: 1000, amount_paid: 1000, payment_status: "paid", paid_at: `${PAID2}T12:00:00.000Z`, payment_method: "upi" });
const lateSplits = purchasePaidSplits(paidLate as any);
check("a fully paid bill books its full amount on the paid day",
  lateSplits.length === 1 && lateSplits[0].day === PAID2 && near(lateSplits[0].amount, 1000) && lateSplits[0].method === "upi");

// 5. Payment history splits each payment onto its own day (and method).
const history = [
  { purchase_id: "p1", amount: 400, method: "cash", paid_at: `${PAID1}T10:00:00.000Z` },
  { purchase_id: "p1", amount: 600, method: "upi", paid_at: `${PAID2}T10:00:00.000Z` },
];
const splitPaid = purchase({ amount_paid: 1000, payment_status: "paid", paid_at: `${PAID2}T10:00:00.000Z`, payment_method: "upi" });
const splits = purchasePaidSplits(splitPaid as any, history as any);
check("history books each payment on its own day", splits.length === 2
  && splits.some((s) => s.day === PAID1 && near(s.amount, 400) && s.method === "cash")
  && splits.some((s) => s.day === PAID2 && near(s.amount, 600) && s.method === "upi"));
check("the split still sums to the settled amount", near(sum(splits), 1000));

// 6. Same day + same method merge into one booking.
const sameDay = purchasePaidSplits(purchase({ amount_paid: 400, payment_status: "partial" }) as any, [
  { purchase_id: "p1", amount: 250, method: "cash", paid_at: `${PAID1}T09:00:00.000Z` },
  { purchase_id: "p1", amount: 150, method: "cash", paid_at: `${PAID1}T18:00:00.000Z` },
] as any);
check("two cash payments on the same day merge into one booking",
  sameDay.length === 1 && sameDay[0].day === PAID1 && near(sameDay[0].amount, 400));

// 7. Inconsistent history falls back instead of dropping money.
const stale = purchasePaidSplits(purchase({ amount_paid: 700, payment_status: "partial" }) as any, [
  { purchase_id: "p1", amount: 200, method: "cash", paid_at: `${PAID1}T10:00:00.000Z` },
] as any);
check("history that does not sum to the paid amount falls back (no money dropped)",
  stale.length === 1 && near(sum(stale), 700) && stale[0].day === BILL);

// 8. History over-running the settled amount is capped (recent-first).
const over = purchasePaidSplits(purchase({ amount_paid: 700, payment_status: "partial", paid_at: `${PAID2}T10:00:00.000Z` }) as any, [
  { purchase_id: "p1", amount: 400, method: "cash", paid_at: `${PAID1}T10:00:00.000Z` },
  { purchase_id: "p1", amount: 500, method: "upi", paid_at: `${PAID2}T10:00:00.000Z` },
] as any);
check("history over the settled amount is capped, most recent last",
  over.length === 2 && near(over[0].amount, 400) && near(over[1].amount, 300) && near(sum(over), 700));

// 9. The bank sections book purchase out by payment day + method.
const rows = [splitPaid];
const pays = history as any[];
const day1 = bankSummaryForDay([], [], rows as any, PAID1, pays);
const day2 = bankSummaryForDay([], [], rows as any, PAID2, pays);
const billDay = bankSummaryForDay([], [], rows as any, BILL, pays);
check("the cash part payment lands in the bank-less day's cash, never in bank sections", day1.totalOut === 0 && day1.lines.length === 0);
check("the UPI part payment shows in that day's UPI section", near(day2.sections.upi.out, 600));
check("nothing is booked on the bill date any more", billDay.totalOut === 0);
check("line keys stay unique across split bookings", new Set([...day1.lines, ...day2.lines].map((l) => l.key)).size === day1.lines.length + day2.lines.length);
const range = bankSummaryForRange([], [], rows as any, pays);
check("the period bank totals equal the settled bank portion", near(range.sections.upi.out, 600) && near(range.totalOut, 600));

// 10. Without history the day summary still matches the old paid-portion rule.
const noHist = bankSummaryForDay([], [], [purchase({ amount_paid: 400, payment_status: "partial", payment_method: "cash" })] as any, BILL);
check("a cash part payment without history books on the bill day (cash, not bank)", noHist.totalOut === 0);

// 11. entryPaidAmount is unchanged for every branch.
check("entryPaidAmount still counts the settled portion", near(entryPaidAmount(purchase() as any), 400) && near(entryPaidAmount(purchase({ payment_status: "paid", amount_paid: 1000 }) as any), 1000));

console.log(failed ? "\nsome checks failed" : "\nall checks passed");
process.exit(failed ? 1 : 0);
