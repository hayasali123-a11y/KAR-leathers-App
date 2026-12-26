import { describe, expect, test } from "bun:test";
import { defaultFactorySettings } from "../seed";
import {
  computePayroll,
  dayStatus,
  dayTypeOf,
  effectiveWeekRate,
  form15Calc,
  form15Opening,
  holidayPaidByPresence,
  isCodeAllowed,
  service480Date,
  service480Status,
  validateAttendanceCode,
  validateWorker,
  type PayrollInput,
} from "../payroll";
import { SHIFTS_SEED } from "../seed";
import type { AttendanceEntry, FactorySettings, Form15Entry, Shift, Worker } from "../types";

const settings: FactorySettings = { id: "main", ...defaultFactorySettings() };
const shifts: Shift[] = SHIFTS_SEED.map((s) => ({ ...s }));

function worker(over: Partial<Worker> = {}): Worker {
  return {
    id: "w1", serial: 1, name: "Test Worker", worker_id: "1001", gender: "Male", father_spouse: "", dob: "1990-01-01",
    present_address: "", permanent_address: "", aadhaar: "", doj: "2020-01-01", designation: "Helper", epf_uan: "", esic_no: "",
    bank_details: "", mobile: "", exit_date: "", pay_type: "Daily", shift: "Labour Day", monthly_salary: 0, day_wage: 600,
    esi_applies: true, ...over,
  };
}

function att(workerId: string, month: string, fn: (date: string, dow: number) => string | null): AttendanceEntry[] {
  const out: AttendanceEntry[] = [];
  const [y, m] = month.split("-").map(Number);
  const n = new Date(y, m, 0).getDate();
  for (let i = 1; i <= n; i++) {
    const date = `${month}-${String(i).padStart(2, "0")}`;
    const code = fn(date, new Date(y, m - 1, i).getDay());
    if (code) out.push({ id: `${workerId}|${date}`, worker_id: workerId, date, month, code: code as any });
  }
  return out;
}

function run(over: Partial<PayrollInput> = {}) {
  return computePayroll({ month: "2026-10", workers: [worker()], settings, shifts, nationalHolidays: [], festivalHolidays: [], entries: [], weekRates: [], ...over });
}

describe("480 days of service", () => {
  test("joining date + 479 days; label Not Completed until that date", () => {
    // 01-01-2024 (day 1) + 479 days = 24-04-2025 (day 480; 2024 is a leap year)
    expect(service480Date("2024-01-01")).toBe("2025-04-24");
    expect(service480Status("2024-01-01", "2025-04-23")).toEqual({ date: "2025-04-24", completed: false, label: "Not Completed" });
    expect(service480Status("2024-01-01", "2025-04-24").completed).toBe(true);
    expect(service480Status("2024-01-01", "2026-12-22").label).toBe("2025-04-24");
    expect(service480Status("", "2026-12-22").label).toBe("Not Completed");
  });
});

describe("monthly pro-rating for joining / exit", () => {
  test("full month minus absent days", () => {
    const w = worker({ pay_type: "Monthly", monthly_salary: 31000, day_wage: 0, doj: "2020-01-01" });
    const entries = att("w1", "2026-10", (d, dw) => (dw === 0 ? null : d === "2026-10-06" ? "A" : "P"));
    const r = run({ workers: [w], entries });
    expect(r.rows.length).toBe(1);
    // 31000 × 31/31 − 1 × 31000/31 = 30000
    expect(r.rows[0].basic_wages).toBe(30000);
    expect(r.rows[0].absent_days).toBe(1);
    // Monthly staff: weekly offs and holidays are always paid, not reduced
    expect(r.rows[0].wo_unpaid).toBe(0);
    expect(r.rows[0].wo_paid).toBe(4); // Sundays 4, 11, 18, 25
  });

  test("joining mid-month pro-rates the salary", () => {
    const w = worker({ pay_type: "Monthly", monthly_salary: 31000, day_wage: 0, doj: "2026-10-15" });
    const entries = att("w1", "2026-10", (d, dw) => (d < "2026-10-15" ? null : dw === 0 ? null : d === "2026-10-20" ? "A" : "P"));
    const r = run({ workers: [w], entries });
    // 17 employed days (15–31 Oct), 1 absent: 31000×17/31 − 31000/31 = 16 × 1000
    expect(r.rows[0].days_employed).toBe(17);
    expect(r.rows[0].absent_days).toBe(1);
    expect(r.rows[0].basic_wages).toBe(16000);
  });

  test("exit mid-month pro-rates and workers outside the month are excluded", () => {
    const w = worker({ pay_type: "Monthly", monthly_salary: 31000, day_wage: 0, doj: "2020-01-01", exit_date: "2026-10-10" });
    const entries = att("w1", "2026-10", (d, dw) => (d > "2026-10-10" || dw === 0 ? null : "P"));
    const r = run({ workers: [w], entries });
    expect(r.rows[0].days_employed).toBe(10);
    expect(r.rows[0].basic_wages).toBe(10000);

    const gone = worker({ id: "w2", serial: 2, doj: "2020-01-01", exit_date: "2026-09-30" });
    const future = worker({ id: "w3", serial: 3, doj: "2026-11-01" });
    const r2 = run({ workers: [gone, future] });
    expect(r2.rows.length).toBe(0);
  });
});

describe("Sunday paid only if the worker came enough days in the Sat–Fri week", () => {
  test("absent one working day → that week's Sunday is unpaid; other Sundays paid", () => {
    const entries = att("w1", "2026-10", (d, dw) => (dw === 0 ? null : d === "2026-10-06" ? "A" : "P"));
    const r = run({ entries, settings: { ...settings, weekly_off_rule: "Conditional", min_days_for_weekly_off: 6 } });
    const row = r.rows[0];
    // Sundays: 04-10 (week 2, 6 working days, 5 present → unpaid), 11-10, 18-10, 25-10 paid
    expect(row.wo_unpaid).toBe(1);
    expect(row.wo_paid).toBe(3);
    expect(row.days_worked).toBe(26); // 27 working days − 1 absent
    // Daily: 26 × 600 + 3 paid Sundays × 600 = 17400
    expect(row.basic_wages).toBe(15600);
    expect(row.leave_holiday_wages).toBe(1800);
    expect(row.total_wages).toBe(17400);
    // Week 2 (03-10..09-10) has 5 worked days and an unpaid Sunday
    expect(row.weekly_worked[1]).toBe(5);
    expect(row.weekly_pay_not_worked[1]).toBe(0);
    expect(row.weekly_pay_not_worked[2]).toBe(1);
  });

  test("paid leave counts towards the 6 days when the setting is on", () => {
    const entries = att("w1", "2026-10", (d, dw) => (dw === 0 ? null : d === "2026-10-06" ? "EL" : "P"));
    const paidLeave = run({ entries }).rows[0];
    expect(paidLeave.wo_paid).toBe(4);
    expect(paidLeave.wo_unpaid).toBe(0);
    expect(paidLeave.el).toBe(1);
    const noLeave = run({ entries, settings: { ...settings, leave_counts_for_weekly_off: false } }).rows[0];
    expect(noLeave.wo_paid).toBe(3);
    expect(noLeave.wo_unpaid).toBe(1);
  });

  test("a week cut by the month end only needs its working days inside the month", () => {
    // August 2026: week 5 = Sat 29, Sun 30, Mon 31. Working days in the month = 2.
    const present = att("w1", "2026-08", (d, dw) => (dw === 0 ? null : "P"));
    const r = run({ month: "2026-08", entries: present });
    const row = r.rows[0];
    expect(row.weekly_worked[4]).toBe(2); // Sat 29, Mon 31
    expect(row.wo_paid).toBe(5); // Sundays 2, 9, 16, 23, 30 all paid (30-08 needs 2 of 2)
    expect(row.wo_unpaid).toBe(0);

    const absentMonday = att("w1", "2026-08", (d, dw) => (dw === 0 ? null : d === "2026-08-31" ? "A" : "P"));
    const r2 = run({ month: "2026-08", entries: absentMonday });
    // Only 1 of the 2 working days in the cut week → Sunday 30-08 unpaid
    expect(r2.rows[0].wo_paid).toBe(4);
    expect(r2.rows[0].wo_unpaid).toBe(1);
    expect(r2.rows[0].weekly_pay_not_worked[4]).toBe(0);
  });

  test("first week cut by the month start: Oct 1–2 needs both days", () => {
    const all = att("w1", "2026-10", (d, dw) => (dw === 0 ? null : "P"));
    const r = run({ entries: all });
    expect(r.rows[0].weekly_worked[0]).toBe(2);
    expect(r.rows[0].weekly_pay_not_worked[0]).toBe(0); // no Sunday inside the month in week 1
    const oneAbsent = att("w1", "2026-10", (d, dw) => (dw === 0 ? null : d === "2026-10-02" ? "A" : "P"));
    const r2 = run({ entries: oneAbsent });
    // Sunday 04-10 is in week 2 (full 6 working days) and is unaffected by week 1
    expect(r2.rows[0].wo_paid).toBe(4);
    expect(r2.rows[0].wo_unpaid).toBe(0);
  });

  test("rules do not apply to monthly staff unless the setting is turned on", () => {
    const w = worker({ pay_type: "Monthly", monthly_salary: 26000, day_wage: 0 });
    const entries = att("w1", "2026-10", (d, dw) => (dw === 0 ? null : d === "2026-10-06" ? "A" : "P"));
    const r = run({ workers: [w], entries });
    expect(r.rows[0].wo_unpaid).toBe(0);
    expect(r.rows[0].wo_paid).toBe(4);
    expect(r.rows[0].basic_wages).toBe(25161); // 26000 − 26000/31
    const r2 = run({ workers: [w], entries, settings: { ...settings, apply_rules_to_monthly: true } });
    // 1 absent + 1 unpaid Sunday → 31000/31... 26000 − 2 × 26000/31 = 24322.58 → 24323
    expect(r2.rows[0].basic_wages).toBe(24323);
  });

  test("working on a weekly off is paid as a present day", () => {
    const entries = att("w1", "2026-10", (_d, dw) => (dw === 0 ? "P" : "P"));
    const r = run({ entries });
    expect(r.rows[0].days_worked).toBe(31);
    expect(r.rows[0].wo_paid).toBe(0);
    expect(r.rows[0].wo_unpaid).toBe(0);
    expect(r.rows[0].basic_wages).toBe(18600);
  });
});

describe("holiday paid only if present on the working day before or after", () => {
  test("nearest working day skips Sundays and other holidays", () => {
    const national = new Set(["2026-01-26"]);
    const festival = new Set<string>();
    const dt = (d: string) => dayTypeOf(d, 0, national, festival);
    const isWork = (d: string) => dt(d) === "WORK";
    const codes = new Map<string, string>([
      ["w1|2026-01-24", "P"], // Saturday before (Sunday 25 is skipped; Saturday is a working day)
      ["w2|2026-01-27", "P"], // Tuesday after
      ["w3|2026-01-22", "P"], // Thursday only
    ]);
    const codeAt = (w: string, d: string) => codes.get(`${w}|${d}`);
    expect(holidayPaidByPresence("w1", "2026-01-26", codeAt, isWork, true)).toBe(true);
    expect(holidayPaidByPresence("w2", "2026-01-26", codeAt, isWork, true)).toBe(true);
    expect(holidayPaidByPresence("w3", "2026-01-26", codeAt, isWork, true)).toBe(false);
    // Immediate previous/next day only: 25-01 is Sunday (not a working day) and 27-01 has no P for w1
    expect(holidayPaidByPresence("w1", "2026-01-26", codeAt, isWork, false)).toBe(false);
    expect(holidayPaidByPresence("w2", "2026-01-26", codeAt, isWork, false)).toBe(true);
  });

  test("holiday on a Saturday: next working day skips Sunday", () => {
    const national = new Set(["2026-08-15"]);
    const isWork = (d: string) => dayTypeOf(d, 0, national, new Set()) === "WORK";
    expect(isWork("2026-08-15")).toBe(false);
    expect(isWork("2026-08-16")).toBe(false); // Sunday
    expect(isWork("2026-08-17")).toBe(true);
    const before = new Map([["w1|2026-08-14", "P"]]);
    const after = new Map([["w1|2026-08-17", "P"]]);
    expect(holidayPaidByPresence("w1", "2026-08-15", (w, d) => before.get(`${w}|${d}`), isWork, true)).toBe(true);
    expect(holidayPaidByPresence("w1", "2026-08-15", (w, d) => after.get(`${w}|${d}`), isWork, true)).toBe(true);
  });

  test("payroll counts a national holiday as paid or unpaid by presence", () => {
    const w = worker({ doj: "2026-01-01" });
    // January 2026: Republic Day Monday 26-01. Worker present on 23-01, absent on 27-01, absent all other days.
    const mk = (extra: Record<string, string>) => att("w1", "2026-01", (d, dw) => (dw === 0 || d === "2026-01-26" ? null : extra[d] ?? "A"));
    const paid = run({ month: "2026-01", workers: [w], nationalHolidays: [{ date: "2026-01-26" }], entries: mk({ "2026-01-23": "P", "2026-01-24": "P", "2026-01-25": "P" }) });
    const row = paid.rows[0];
    expect(row.nh_paid).toBe(1);
    expect(row.nh_unpaid).toBe(0);
    const unpaid = run({ month: "2026-01", workers: [w], nationalHolidays: [{ date: "2026-01-26" }], entries: mk({ "2026-01-23": "A", "2026-01-27": "A" }) });
    expect(unpaid.rows[0].nh_paid).toBe(0);
    expect(unpaid.rows[0].nh_unpaid).toBe(1);
    // present on 23-01 and 24-01 but removed 27-01: still paid through the day before
    const after = run({ month: "2026-01", workers: [w], nationalHolidays: [{ date: "2026-01-26" }], entries: mk({ "2026-01-23": "A", "2026-01-27": "P" }) });
    expect(after.rows[0].nh_paid).toBe(1);
  });
});

describe("PF / ESI rounding and weekly wage rates", () => {
  test("PF 12% capped at the ceiling, rounded to the rupee", () => {
    const monthly = worker({ pay_type: "Monthly", monthly_salary: 20000, day_wage: 0 });
    const entries = att("w1", "2026-10", (_d, dw) => (dw === 0 ? null : "P"));
    const r = run({ workers: [monthly], entries });
    expect(r.rows[0].pf).toBe(2400); // 20000 × 12%
    expect(r.rows[0].esi).toBe(150); // 20000 × 0.75%
  });

  test("ESI is 0.75% rounded UP and only up to the wage limit", () => {
    const e = att("w1", "2026-10", (_d, dw) => (dw === 0 ? null : "P"));
    // Daily 600 × 31 = 18600 → ESI 139.5 → 140
    const low = run({ entries: e });
    expect(low.rows[0].total_wages).toBe(18600);
    expect(low.rows[0].esi).toBe(140);
    // Daily 700 × 31 = 21700 > 21000 → ESI 0
    const high = run({ workers: [worker({ day_wage: 700 })], entries: e });
    expect(high.rows[0].total_wages).toBe(21700);
    expect(high.rows[0].esi).toBe(0);
    // ESI flag No → 0
    const optedOut = run({ workers: [worker({ esi_applies: false })], entries: e });
    expect(optedOut.rows[0].esi).toBe(0);
    // PF on daily total wages: 18600 × 12% = 2232
    expect(low.rows[0].pf).toBe(2232);
  });

  test("wage rate changes are per week and carry forward", () => {
    const w = worker({ day_wage: 600 });
    const typed = [
      { worker_id: "w1", week: 1, rate: 650 },
      { worker_id: "w1", week: 3, rate: 700 },
    ];
    expect(effectiveWeekRate(w, 1, typed, true)).toBe(650);
    expect(effectiveWeekRate(w, 2, typed, true)).toBe(650);
    expect(effectiveWeekRate(w, 3, typed, true)).toBe(700);
    expect(effectiveWeekRate(w, 6, typed, true)).toBe(700);
    expect(effectiveWeekRate(w, 2, typed, false)).toBe(600);
    const entries = att("w1", "2026-10", (_d, dw) => (dw === 0 ? null : "P"));
    const r = run({ entries, weekRates: typed });
    const row = r.rows[0];
    // Week 1: 2 days × 650; week 2: 6 × 650; weeks 3–5: 6 × 700 each; week 6: 1 × 700
    expect(row.weekly_rates).toEqual([650, 650, 700, 700, 700, 700]);
    expect(row.basic_wages).toBe(2 * 650 + 6 * 650 + 6 * 700 + 6 * 700 + 6 * 700 + 1 * 700);
    // Paid Sundays: weeks 2,3,4,5 (4 × 700? week 2 at 650; weeks 3-5 at 700) → week2 650 + weeks 3,4,5 3×700
    expect(row.leave_holiday_wages).toBe(650 + 3 * 700);
  });
});

describe("attendance validation and leave carry-forward", () => {
  test("codes: working days accept P/A/EL/CL/ML/OL; WO/NH/FH cells are locked to blank or P", () => {
    expect(isCodeAllowed("WORK", "EL")).toBe(true);
    expect(isCodeAllowed("WORK", "X")).toBe(false);
    expect(isCodeAllowed("WO", "")).toBe(true);
    expect(isCodeAllowed("WO", "P")).toBe(true);
    expect(isCodeAllowed("WO", "EL")).toBe(false);
    expect(validateAttendanceCode("NH", "A")).toContain("automatic");
    expect(validateAttendanceCode("WORK", "CL")).toBeNull();
  });

  test("auto day status", () => {
    const w = worker({ doj: "2026-10-05", exit_date: "2026-10-20" });
    expect(dayStatus(w, "2026-10-04", undefined, "WO", settings)).toBe("-");
    expect(dayStatus(w, "2026-10-11", undefined, "WO", settings)).toBe("WO");
    expect(dayStatus(w, "2026-10-11", "P", "WO", settings)).toBe("P");
    expect(dayStatus(w, "2026-10-12", undefined, "WORK", settings)).toBe("A");
    expect(dayStatus(w, "2026-10-12", undefined, "WORK", { blank_is_absent: false })).toBe("P");
    expect(dayStatus(w, "2026-10-21", undefined, "WORK", settings)).toBe("X");
  });

  test("duplicate worker IDs and exit before joining are rejected", () => {
    const a = worker();
    const b = worker({ id: "w2", worker_id: "1001" });
    expect(validateWorker(b, [a], "w2").errors[0]).toContain("already used");
    expect(validateWorker(b, [a], "w1").errors.length).toBe(0);
    expect(validateWorker(worker({ doj: "2026-10-10", exit_date: "2026-10-01" }), [], "w1").errors.length).toBe(1);
  });

  test("Form 15 leave balance carries across months", () => {
    const entries: Form15Entry[] = [
      { id: "w1|2026-09", worker_id: "w1", month: "2026-09", leave_opening_typed: 10, leave_earned: 2, leave_from: "", leave_to: "", leave_availed_days: 3 },
      { id: "w1|2026-10", worker_id: "w1", month: "2026-10", leave_opening_typed: null, leave_earned: 1.5, leave_from: "2026-10-12", leave_to: "2026-10-13", leave_availed_days: 2 },
      { id: "w1|2026-11", worker_id: "w1", month: "2026-11", leave_opening_typed: 0, leave_earned: 0, leave_from: "", leave_to: "", leave_availed_days: 0 },
    ];
    expect(form15Opening("w1", "2026-09", entries)).toEqual({ hasPrev: false, opening: 0 });
    const sep = form15Calc("w1", "2026-09", entries);
    expect(sep.balance).toBe(9); // 10 + 2 − 3
    const oct = form15Calc("w1", "2026-10", entries);
    expect(oct.hasPrev).toBe(true);
    expect(oct.opening).toBe(9);
    expect(oct.balance).toBe(8.5);
    const nov = form15Calc("w1", "2026-11", entries);
    expect(nov.opening).toBe(8.5);
    expect(nov.balance).toBe(8.5);
  });

  test("payroll errors list invalid attendance codes", () => {
    const entries = att("w1", "2026-10", (_d, dw) => (dw === 0 ? "EL" : "P"));
    const r = run({ entries });
    expect(r.errors.length).toBeGreaterThan(0);
    expect(r.errors[0]).toContain("automatic");
  });
});
