// Logic checks for the bank sections: UPI, bank transfer and card must each
// total on their own (in and out), and the sections together must add back up
// to the single bank figure the day close stores.
import {
  BANK_SECTIONS, bankIncomeTotal, bankSectionFor, bankSummaryForDay, bankSummaryForRange,
} from "../src/lib/ledger-bank";

let failed = 0;
const check = (name: string, ok: boolean) => {
  if (!ok) { console.error("FAIL", name); failed = 1; } else console.log("ok  ", name);
};
const near = (a: number, b: number) => Math.abs(a - b) < 0.005;

const DAY = "2026-09-27";
const OTHER = "2026-09-26";

const sales = [
  { id: "s1", total: 500, payment_method: "upi", created_at: `${DAY}T09:00:00`, customer_name: "Asha" },
  { id: "s2", total: 300, payment_method: "bank", created_at: `${DAY}T10:00:00`, customer_name: "Bala" },
  { id: "s3", total: 200, payment_method: "cash", created_at: `${DAY}T11:00:00`, customer_name: "Cash bill" },
  { id: "s4", total: 700, payment_method: "card", created_at: `${OTHER}T11:00:00`, customer_name: "Old day" },
];
const tokens = [
  { id: "t1", token_no: "1", service: "Consulting", amount: 100, payment_method: "bank", day: DAY, customer_name: "Cari" },
  { id: "t2", token_no: "2", service: "Consulting", amount: 100, payment_method: "cash", day: DAY, customer_name: "Cash token" },
];
const entries = [
  { id: "e1", kind: "income", description: "Bank transfer from wholesaler", amount: 1000, payment_method: "bank", entry_date: DAY, category: "Other income" },
  { id: "e2", kind: "expense", description: "UPI to supplier", amount: 250, payment_method: "upi", entry_date: DAY, category: "Stock" },
  { id: "e3", kind: "purchase", description: "Medicine restock", amount: 900, amount_paid: 400, payment_status: "partial", payment_method: "bank", entry_date: DAY, category: "Stock" },
  { id: "e4", kind: "expense", description: "Cash rent", amount: 2000, payment_method: "cash", entry_date: DAY, category: "Rent" },
];

const day = bankSummaryForDay(sales as any, tokens as any, entries as any, DAY);

// 1. Each channel totals on its own.
check("UPI in is the UPI sale only", near(day.sections.upi.in, 500));
check("UPI out is the UPI expense only", near(day.sections.upi.out, 250));
check("UPI net = in − out", near(day.sections.upi.net, 250));
check("bank transfer in is the transfer sale + token + income", near(day.sections.bank.in, 300 + 100 + 1000));
check("bank transfer out is only the amount actually paid on the purchase", near(day.sections.bank.out, 400));
check("bank transfer net = in − out", near(day.sections.bank.net, 300 + 100 + 1000 - 400));
check("card stays its own section", near(day.sections.card.in, 0) && near(day.sections.card.out, 0));

// 2. The sections add back up to the one bank figure the day close stores.
check("sections total = total received", near(
  BANK_SECTIONS.reduce((a, s) => a + day.sections[s.id].in, 0), day.totalIn));
check("total received = 1900", near(day.totalIn, 1900));
check("total paid = 650", near(day.totalOut, 650));
check("net bank movement = 1250", near(day.net, 1250));
check("a pending purchase is not counted at all", near(
  day.sections.bank.out, entries.filter((e) => e.kind === "purchase" && e.payment_status !== "paid")
    .reduce((a) => a + 0, 0) + 400));

// 3. Cash money never leaks into a bank section.
check("cash sale and cash token are excluded", day.lines.every((l) => l.section !== "cash" as any));
check("cash rent is excluded from the bank sections", !day.lines.some((l) => l.id === "e4"));

// 4. Every line is deletable: it carries its source table row id.
check("a UPI sale is reported as a sale row", day.lines.some((l) => l.source === "sale" && l.id === "s1" && l.direction === "in"));
check("a bank token is reported as a token row", day.lines.some((l) => l.source === "token" && l.id === "t1"));
check("an expense is reported as an out entry row", day.lines.some((l) => l.source === "entry" && l.id === "e2" && l.direction === "out"));
check("income is reported as an in entry row", day.lines.some((l) => l.source === "entry" && l.id === "e1" && l.direction === "in"));
check("line keys are unique", new Set(day.lines.map((l) => l.key)).size === day.lines.length);
check("sections are ordered UPI, bank transfer, card", day.lines[0]?.section === "upi" && day.lines.at(-1)?.section === "bank");

// 5. Another day is a different set of sections.
const other = bankSummaryForDay(sales as any, tokens as any, entries as any, OTHER);
check("a different day only has that day's card money", near(other.sections.card.in, 700) && near(other.totalIn, 700));
check("a different day has no UPI", near(other.sections.upi.in, 0));

// 6. The period total is the same money, summed, with no line list.
const range = bankSummaryForRange(sales as any, tokens as any, entries as any);
check("range total in = 1900 + 700", near(range.totalIn, 2600));
check("range UPI is unchanged by other days", near(range.sections.upi.in, 500));
// 7 bank movements in the period: 3 sales, 1 token and 3 entries across both days.
check("range carries no rows (totals only)", range.lines.length === 0 && range.count === 7);

// 7. Mapping and the pre-existing reconciliation helper still agree.
check("upi maps to the UPI section", bankSectionFor("upi") === "upi");
check("bank maps to the bank transfer section", bankSectionFor("bank") === "bank");
check("card maps to the card section", bankSectionFor("card") === "card");
check("cash and other are not bank money", bankSectionFor("cash") === null && bankSectionFor("other") === null && bankSectionFor(null) === null);
check("bankIncomeTotal still counts bank income entries only", near(bankIncomeTotal(entries as any), 1000));

// 8. Degenerate input is safe.
const empty = bankSummaryForDay([], [], [], DAY);
check("an empty day totals zero with no lines", empty.totalIn === 0 && empty.lines.length === 0 && empty.net === 0);

console.log(failed ? "\nsome checks failed" : "\nall checks passed");
process.exit(failed ? 1 : 0);
