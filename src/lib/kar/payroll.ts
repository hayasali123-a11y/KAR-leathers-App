/** Module B: attendance day status, wage weeks, weekly-off/holiday pay rules, payroll and Form 15/25 helpers. */
import { round0, roundUp0 } from "./codes";
import { addDays, buildWageWeeks, dateRange, daysInMonth, dow, monthDays, monthEnd, monthStart, type WageWeek } from "./dates";
import type {
  AttCode,
  AttendanceEntry,
  FactorySettings,
  FestivalHoliday,
  Form15Entry,
  NationalHoliday,
  Shift,
  WageWeekRate,
  Worker,
} from "./types";

export type DayType = "WORK" | "WO" | "NH" | "FH";

/** Date on which 480 days of service are completed = joining date + 479 days. */
export function service480Date(doj: string): string {
  if (!doj) return "";
  return addDays(doj, 479);
}

export function service480Status(doj: string, today: string): { date: string; completed: boolean; label: string } {
  const date = service480Date(doj);
  if (!date) return { date: "", completed: false, label: "Not Completed" };
  const completed = today >= date;
  return { date, completed, label: completed ? date : "Not Completed" };
}

/** Day type of a date. National holiday > festival holiday > weekly off > working day. */
export function dayTypeOf(date: string, weeklyOffDay: number, nationalDates: Set<string>, festivalDates: Set<string>): DayType {
  if (nationalDates.has(date)) return "NH";
  if (festivalDates.has(date)) return "FH";
  if (dow(date) === weeklyOffDay) return "WO";
  return "WORK";
}

export function isEmployedOn(worker: Pick<Worker, "doj" | "exit_date">, date: string): boolean {
  if (!worker.doj || date < worker.doj) return false;
  if (worker.exit_date && date > worker.exit_date) return false;
  return true;
}

/** Worker employed at any time during the month. */
export function isActiveInMonth(worker: Pick<Worker, "doj" | "exit_date">, month: string): boolean {
  if (!worker.doj) return false;
  const start = monthStart(month);
  const end = monthEnd(month);
  if (worker.doj > end) return false;
  if (worker.exit_date && worker.exit_date < start) return false;
  return true;
}

export function daysEmployedInMonth(worker: Pick<Worker, "doj" | "exit_date">, month: string): number {
  return monthDays(month).filter((d) => isEmployedOn(worker, d)).length;
}

/**
 * Allowed attendance codes. Weekly-off / holiday cells fill automatically, so they are
 * locked to blank or P (worked on the holiday). Working days accept any valid code.
 */
export function isCodeAllowed(dayType: DayType, code: string): boolean {
  if (code === "") return true;
  if (!["P", "A", "EL", "CL", "ML", "OL"].includes(code)) return false;
  if (dayType !== "WORK") return code === "P";
  return true;
}

export function validateAttendanceCode(dayType: DayType, code: string): string | null {
  if (!isCodeAllowed(dayType, code)) {
    if (dayType !== "WORK") return `${dayType} cells fill automatically. Only blank or P (worked) is allowed.`;
    return `Invalid attendance code "${code}". Use P, A, EL, CL, ML or OL.`;
  }
  return null;
}

/** Auto day status shown on Form 25 and in the day view. */
export function dayStatus(
  worker: Pick<Worker, "doj" | "exit_date">,
  date: string,
  code: string | undefined,
  dayType: DayType,
  settings: Pick<FactorySettings, "blank_is_absent">,
): "-" | "X" | "P" | "A" | "WO" | "NH" | "FH" | "EL" | "CL" | "ML" | "OL" {
  if (worker.doj && date < worker.doj) return "-";
  if (worker.exit_date && date > worker.exit_date) return "X";
  if (code === "P" || code === "A" || code === "EL" || code === "CL" || code === "ML" || code === "OL") return code;
  if (dayType !== "WORK") return dayType;
  return settings.blank_is_absent ? "A" : "P";
}

/* --------------------------- worker validation --------------------------- */

export function validateWorker(
  w: Partial<Worker>,
  others: Worker[],
  selfId?: string,
): { errors: string[]; warnings: string[] } {
  const errors: string[] = [];
  const warnings: string[] = [];
  const wid = (w.worker_id || "").trim();
  if (wid && others.some((o) => o.id !== selfId && (o.worker_id || "").trim().toLowerCase() === wid.toLowerCase())) {
    errors.push(`Worker ID "${wid}" is already used by another worker.`);
  }
  if (w.doj && w.exit_date && w.exit_date < w.doj) errors.push("Date of exit is before the date of entry into service.");
  if (w.dob && w.doj && w.dob >= w.doj) warnings.push("Date of birth is on or after the joining date.");
  if (w.dob && w.doj) {
    const age = (new Date(w.doj).getTime() - new Date(w.dob).getTime()) / (365.25 * 86400000);
    if (age < 18 && age > 14 && w.gender && !/Adolescent/i.test(w.gender)) {
      warnings.push("Worker is under 18. Gender should be Male Adolescent / Female Adolescent for Form 12.");
    }
  }
  return { errors, warnings };
}

/* ------------------------------ wage rates ------------------------------ */

export function effectiveWeekRate(
  worker: Pick<Worker, "id" | "day_wage">,
  week: number,
  typed: Pick<WageWeekRate, "week" | "rate">[],
  carryForward: boolean,
): number {
  // `typed` holds the wage-week rates for this worker (filter by worker_id before calling).
  const has = (r: Pick<WageWeekRate, "week" | "rate">) => r.rate !== null && r.rate !== undefined && (r.rate as any) !== "";
  const thisWeek = typed.find((r) => Number(r.week) === week && has(r));
  if (thisWeek) return Number(thisWeek.rate) || 0;
  if (carryForward) {
    const prior = typed
      .filter((r) => Number(r.week) < week && has(r))
      .sort((a, b) => Number(b.week) - Number(a.week));
    if (prior.length) return Number(prior[0].rate) || 0;
  }
  return Number(worker.day_wage) || 0;
}

/* -------------------------------- payroll -------------------------------- */

export interface PayrollRow {
  worker_id: string;
  serial: number;
  name: string;
  worker_id_no: string;
  gender: string;
  designation: string;
  pay_type: string;
  shift: string;
  shift_start: string;
  shift_rest: string;
  shift_end: string;
  shift_hours: number;
  esi_applies: boolean;
  active: boolean;
  weekly_worked: number[];
  days_worked: number;
  wo_paid: number;
  wo_unpaid: number;
  nh_paid: number;
  nh_unpaid: number;
  fh_paid: number;
  fh_unpaid: number;
  el: number;
  cl: number;
  ml: number;
  ol: number;
  leave_days: number;
  absent_days: number;
  worked_on_nh: number;
  worked_on_fh: number;
  days_employed: number;
  paid_days: number;
  days_for_form15: number;
  weekly_rates: number[];
  weekly_pay_not_worked: number[];
  basic_wages: number;
  leave_holiday_wages: number;
  total_wages: number;
  normal_rate: number;
  cash_equivalent_leave: number;
  pf: number;
  esi: number;
  lwf: number;
  total_deductions: number;
  net_payable: number;
}

export interface PayrollResult {
  month: string;
  weeks: WageWeek[];
  rows: PayrollRow[];
  totals: {
    workers: number;
    days_worked: number;
    paid_days: number;
    days_for_form15: number;
    basic_wages: number;
    leave_holiday_wages: number;
    total_wages: number;
    pf: number;
    esi: number;
    lwf: number;
    total_deductions: number;
    net_payable: number;
  };
  genderCounts: { men: number; women: number; male_adolescent: number; female_adolescent: number };
  errors: string[];
}

export interface PayrollInput {
  month: string;
  workers: Worker[];
  settings: FactorySettings;
  shifts: Shift[];
  nationalHolidays: Pick<NationalHoliday, "date">[];
  festivalHolidays: Pick<FestivalHoliday, "date">[];
  entries: Pick<AttendanceEntry, "worker_id" | "date" | "code">[];
  weekRates: Pick<WageWeekRate, "worker_id" | "week" | "rate">[];
}

const LEAVE_CODES = new Set(["EL", "CL", "ML", "OL"]);

/** Is the worker "present" on a day for the weekly-off rule? */
function presentForWeeklyOff(
  code: string | undefined,
  dayType: DayType,
  settings: Pick<FactorySettings, "leave_counts_for_weekly_off" | "blank_is_absent">,
): boolean {
  if (code === "P") return true;
  if (code && LEAVE_CODES.has(code)) return settings.leave_counts_for_weekly_off;
  if (!code && dayType === "WORK" && !settings.blank_is_absent) return true; // blank counted as present
  return false;
}

/** Holiday paid-if-present rule: present on the working day before or after the holiday. */
export function holidayPaidByPresence(
  workerId: string,
  holiday: string,
  codeAt: (workerId: string, date: string) => string | undefined,
  isFactoryWorkDay: (date: string) => boolean,
  nearestWorking: boolean,
): boolean {
  const check = (step: 1 | -1): boolean => {
    let d = addDays(holiday, step);
    if (nearestWorking) {
      for (let i = 0; i < 60 && !isFactoryWorkDay(d); i++) d = addDays(d, step);
      if (!isFactoryWorkDay(d)) return false;
    } else if (!isFactoryWorkDay(d)) {
      return false;
    }
    return codeAt(workerId, d) === "P";
  };
  return check(-1) || check(1);
}

/**
 * Full payroll for a month. Only workers employed during the month are returned.
 */
export function computePayroll(input: PayrollInput): PayrollResult {
  const { month, settings, shifts } = input;
  const errors: string[] = [];
  const days = monthDays(month);
  const dim = days.length;
  const weeks = buildWageWeeks(month, settings.week_start_day);
  const weekOf = new Map<string, number>();
  for (const w of weeks) for (const d of w.days) weekOf.set(d, w.week);

  const nationalSet = new Set(input.nationalHolidays.map((h) => h.date));
  const festivalSet = new Set(input.festivalHolidays.map((h) => h.date));
  const dtOf = (d: string) => dayTypeOf(d, settings.weekly_off_day, nationalSet, festivalSet);
  const dayType = new Map(days.map((d) => [d, dtOf(d)]));
  const isFactoryWorkDay = (d: string) => dtOf(d) === "WORK";

  const entryMap = new Map<string, string>();
  for (const e of input.entries) {
    const dt = dtOf(e.date);
    const err = validateAttendanceCode(dt, e.code);
    if (err) errors.push(`${e.worker_id} ${e.date}: ${err}`);
    entryMap.set(`${e.worker_id}|${e.date}`, e.code);
  }
  const codeAt = (workerId: string, date: string) => entryMap.get(`${workerId}|${date}`);
  const rateAt = (worker: Worker, week: number) =>
    effectiveWeekRate(worker, week, input.weekRates.filter((r) => r.worker_id === worker.id), settings.carry_forward_rate);

  const rows: PayrollRow[] = [];
  const genderCounts = { men: 0, women: 0, male_adolescent: 0, female_adolescent: 0 };

  const sortedWorkers = [...input.workers].sort((a, b) => (a.serial ?? 0) - (b.serial ?? 0));
  for (const w of sortedWorkers) {
    if (!isActiveInMonth(w, month)) continue;
    // worker validation (duplicate IDs reported once per worker)
    const v = validateWorker(w, input.workers, w.id);
    for (const e of v.errors) errors.push(`${w.name || w.worker_id || "Worker"}: ${e}`);

    const weekly_worked = new Array(weeks.length).fill(0);
    let days_worked = 0;
    let wo_paid = 0, wo_unpaid = 0, nh_paid = 0, nh_unpaid = 0, fh_paid = 0, fh_unpaid = 0;
    let el = 0, cl = 0, ml = 0, ol = 0, absent_days = 0, worked_on_nh = 0, worked_on_fh = 0;
    const leaveByWeek = new Array(weeks.length).fill(0);
    const woPaidByWeek = new Array(weeks.length).fill(false);

    // Weekly-off rule: qualifying days per week
    const woDaysByWeek = new Map<number, string[]>();
    for (const d of days) {
      if (!isEmployedOn(w, d)) continue;
      if (dayType.get(d) === "WO") {
        const wk = weekOf.get(d)!;
        if (!woDaysByWeek.has(wk)) woDaysByWeek.set(wk, []);
        woDaysByWeek.get(wk)!.push(d);
      }
    }
    const weekQualifies = (week: WageWeek): boolean => {
      if (settings.weekly_off_rule === "Yes") return true;
      if (settings.weekly_off_rule === "No") return false;
      const employedDays = week.days.filter((d) => isEmployedOn(w, d));
      // Working days of this week that fall inside the month (weekly offs excluded).
      const workingDays = employedDays.filter((d) => dayType.get(d) === "WORK");
      if (workingDays.length === 0) return false;
      // Full week → N days. A week cut by month end (or by joining / exit) only needs its working days.
      const required = Math.min(Math.max(0, Number(settings.min_days_for_weekly_off) || 0), workingDays.length);
      let qualifying = 0;
      for (const d of employedDays) {
        // Present (P) or paid leave (if the setting says so); blank-present working days also count.
        if (presentForWeeklyOff(codeAt(w.id, d), dayType.get(d)!, settings)) qualifying++;
      }
      return qualifying >= required && required > 0;
    };
    const qualifiesByWeek = new Map<number, boolean>();
    for (const wk of weeks) qualifiesByWeek.set(wk.week, weekQualifies(wk));

    for (const d of days) {
      if (!isEmployedOn(w, d)) continue;
      const dt = dayType.get(d)!;
      const wk = weekOf.get(d) ?? 1;
      const wi = wk - 1;
      const code = (codeAt(w.id, d) || "") as AttCode | "";
      // Invalid codes for the day type are reported in errors and ignored for pay.
      const ec = validateAttendanceCode(dt, code) ? "" : code;
      let worked = false;
      if (ec === "P") worked = true;
      else if (!ec && dt === "WORK" && !settings.blank_is_absent) worked = true;

      if (worked) {
        days_worked++;
        weekly_worked[wi]++;
        if (dt === "NH") worked_on_nh++;
        if (dt === "FH") worked_on_fh++;
        // worked on a weekly off = present, no separate weekly-off pay
        continue;
      }
      if (ec === "A") {
        absent_days++;
        continue;
      }
      if (ec && LEAVE_CODES.has(ec)) {
        if (ec === "EL") el++;
        else if (ec === "CL") cl++;
        else if (ec === "ML") ml++;
        else ol++;
        leaveByWeek[wi]++;
        continue;
      }
      if (dt === "WORK") {
        // blank working day, counted as absent (blank_is_absent true)
        absent_days++;
        continue;
      }
      // No code on a weekly off / holiday → pay rule
      const rulesApply = w.pay_type === "Daily" || settings.apply_rules_to_monthly;
      if (dt === "WO") {
        const paid = rulesApply ? settings.weekly_off_rule !== "No" && (settings.weekly_off_rule === "Yes" || qualifiesByWeek.get(wk) === true) : true;
        if (paid) {
          wo_paid++;
          woPaidByWeek[wi] = true;
        } else wo_unpaid++;
      } else {
        // NH / FH
        let paid: boolean;
        if (!rulesApply) paid = true;
        else if (settings.holiday_rule === "Yes") paid = true;
        else if (settings.holiday_rule === "No") paid = false;
        else paid = holidayPaidByPresence(w.id, d, codeAt, isFactoryWorkDay, settings.holiday_check_nearest_working);
        if (dt === "NH") {
          if (paid) nh_paid++;
          else nh_unpaid++;
        } else {
          if (paid) fh_paid++;
          else fh_unpaid++;
        }
      }
    }

    const weekly_rates = weeks.map((wk) => rateAt(w, wk.week));
    // Paid-not-worked days per week = paid leave + paid weekly offs + paid holidays in that week
    const paidHolidaysByWeek = new Array(weeks.length).fill(0);
    for (const d of days) {
      if (!isEmployedOn(w, d)) continue;
      const dt = dayType.get(d)!;
      if (dt !== "NH" && dt !== "FH") continue;
      const code = codeAt(w.id, d) || "";
      if (code) continue; // worked or otherwise coded
      const wk = (weekOf.get(d) ?? 1) - 1;
      const rulesApply = w.pay_type === "Daily" || settings.apply_rules_to_monthly;
      let paid: boolean;
      if (!rulesApply) paid = true;
      else if (settings.holiday_rule === "Yes") paid = true;
      else if (settings.holiday_rule === "No") paid = false;
      else paid = holidayPaidByPresence(w.id, d, codeAt, isFactoryWorkDay, settings.holiday_check_nearest_working);
      if (paid) paidHolidaysByWeek[wk]++;
    }
    const weekly_pay_not_worked = weeks.map(
      (wk, i) => leaveByWeek[i] + (woPaidByWeek[i] ? (woDaysByWeek.get(wk.week)?.length ?? 0) : 0) + paidHolidaysByWeek[i],
    );

    const days_employed = days.filter((d) => isEmployedOn(w, d)).length;
    const leave_days = el + cl + ml + ol;
    const paid_days = days_worked + leave_days + wo_paid + nh_paid + fh_paid;

    // Basic wages
    let basic_wages: number;
    if (w.pay_type === "Monthly") {
      const salary = Number(w.monthly_salary) || 0;
      const divisor = Number(settings.days_divisor) > 0 ? Number(settings.days_divisor) : dim;
      const unpaidExtra = settings.apply_rules_to_monthly ? wo_unpaid + nh_unpaid + fh_unpaid : 0;
      basic_wages = round0((salary * days_employed) / dim - ((absent_days + unpaidExtra) * salary) / divisor);
      if (basic_wages < 0) basic_wages = 0;
    } else {
      basic_wages = 0;
      for (let i = 0; i < weeks.length; i++) basic_wages += weekly_worked[i] * weekly_rates[i];
      basic_wages = round0(basic_wages);
    }
    // Leave & holiday wages (daily workers only)
    let leave_holiday_wages = 0;
    if (w.pay_type === "Daily") {
      let sum = 0;
      for (let i = 0; i < weeks.length; i++) sum += weekly_pay_not_worked[i] * weekly_rates[i];
      leave_holiday_wages = round0(sum);
    }
    const total_wages = basic_wages + leave_holiday_wages;

    // Statutory deductions
    const wageBasis = w.pay_type === "Monthly" ? Number(w.monthly_salary) || 0 : total_wages;
    const pf = round0(Math.min(wageBasis, Number(settings.pf_ceiling) || 0) * (Number(settings.pf_rate) || 0));
    const esi = w.esi_applies !== false && total_wages <= (Number(settings.esi_limit) || 0) ? roundUp0(total_wages * (Number(settings.esi_rate) || 0)) : 0;
    const lwf = Number(settings.lwf) || 0;
    const total_deductions = pf + esi + lwf;
    const normal_rate = w.pay_type === "Monthly" ? Number(w.monthly_salary) || 0 : (weekly_rates[weeks.length - 1] ?? Number(w.day_wage)) || 0;
    const cash_equivalent_leave = w.pay_type === "Daily" ? leave_holiday_wages : 0;

    const shiftName = w.shift || (w.pay_type === "Monthly" ? settings.default_shift_monthly : settings.default_shift_daily);
    const shift = shifts.find((s) => s.name === shiftName);

    rows.push({
      worker_id: w.id,
      serial: w.serial,
      name: w.name,
      worker_id_no: w.worker_id,
      gender: w.gender,
      designation: w.designation,
      pay_type: w.pay_type,
      shift: shiftName,
      shift_start: shift?.commence ?? "",
      shift_rest: shift?.rest ?? "",
      shift_end: shift?.end ?? "",
      shift_hours: Number(shift?.hours) || 0,
      esi_applies: w.esi_applies !== false,
      active: true,
      weekly_worked,
      days_worked,
      wo_paid,
      wo_unpaid,
      nh_paid,
      nh_unpaid,
      fh_paid,
      fh_unpaid,
      el,
      cl,
      ml,
      ol,
      leave_days,
      absent_days,
      worked_on_nh,
      worked_on_fh,
      days_employed,
      paid_days,
      days_for_form15: paid_days,
      weekly_rates,
      weekly_pay_not_worked,
      basic_wages,
      leave_holiday_wages,
      total_wages,
      normal_rate,
      cash_equivalent_leave,
      pf,
      esi,
      lwf,
      total_deductions,
      net_payable: total_wages - total_deductions,
    });

    if (w.gender === "Male") genderCounts.men++;
    else if (w.gender === "Female") genderCounts.women++;
    else if (w.gender === "Male Adolescent") genderCounts.male_adolescent++;
    else if (w.gender === "Female Adolescent") genderCounts.female_adolescent++;
  }

  // Duplicate worker ID errors are reported once per worker above; de-duplicate identical messages
  const uniqErrors = [...new Set(errors)];
  const sum = (k: keyof PayrollRow) => rows.reduce((a, r) => a + (Number(r[k]) || 0), 0);
  return {
    month,
    weeks,
    rows,
    totals: {
      workers: rows.length,
      days_worked: sum("days_worked"),
      paid_days: sum("paid_days"),
      days_for_form15: sum("days_for_form15"),
      basic_wages: sum("basic_wages"),
      leave_holiday_wages: sum("leave_holiday_wages"),
      total_wages: sum("total_wages"),
      pf: sum("pf"),
      esi: sum("esi"),
      lwf: sum("lwf"),
      total_deductions: sum("total_deductions"),
      net_payable: sum("net_payable"),
    },
    genderCounts,
    errors: uniqErrors,
  };
}

/* ------------------------------ Form 15 helpers ------------------------------ */

export interface Form15Calc {
  hasPrev: boolean;
  opening: number;
  earned: number;
  availed: number;
  balance: number;
  entry?: Form15Entry;
}

/**
 * Leave balance carried across months. Each month's closing balance = its opening + earned − availed.
 * The opening of the earliest stored month comes from the typed opening balance; later months
 * open with the previous month's closing balance.
 */
export function form15Opening(workerId: string, month: string, entries: Form15Entry[]): { hasPrev: boolean; opening: number } {
  const mine = entries.filter((e) => e.worker_id === workerId && e.month < month).sort((a, b) => a.month.localeCompare(b.month));
  if (!mine.length) return { hasPrev: false, opening: 0 };
  let bal = 0;
  for (let i = 0; i < mine.length; i++) {
    const e = mine[i];
    const open = i === 0 ? Number(e.leave_opening_typed) || 0 : bal;
    bal = open + (Number(e.leave_earned) || 0) - (Number(e.leave_availed_days) || 0);
  }
  return { hasPrev: true, opening: bal };
}

export function form15Calc(workerId: string, month: string, entries: Form15Entry[]): Form15Calc {
  const cur = entries.find((e) => e.worker_id === workerId && e.month === month);
  const prev = form15Opening(workerId, month, entries);
  const opening = prev.hasPrev ? prev.opening : Number(cur?.leave_opening_typed) || 0;
  const earned = Number(cur?.leave_earned) || 0;
  const availed = Number(cur?.leave_availed_days) || 0;
  return { hasPrev: prev.hasPrev, opening, earned, availed, balance: opening + earned - availed, entry: cur };
}

/* ------------------------------ Form 25 grid ------------------------------ */

export function form25DayStatuses(
  worker: Pick<Worker, "id" | "doj" | "exit_date">,
  month: string,
  settings: FactorySettings,
  nationalHolidays: Pick<NationalHoliday, "date">[],
  festivalHolidays: Pick<FestivalHoliday, "date">[],
  entries: Pick<AttendanceEntry, "worker_id" | "date" | "code">[],
): { date: string; status: string; dayType: DayType }[] {
  const national = new Set(nationalHolidays.map((h) => h.date));
  const festival = new Set(festivalHolidays.map((h) => h.date));
  const codes = new Map(entries.filter((e) => e.worker_id === worker.id).map((e) => [e.date, e.code]));
  return monthDays(month).map((date) => {
    const dt = dayTypeOf(date, settings.weekly_off_day, national, festival);
    return { date, status: dayStatus(worker, date, codes.get(date), dt, settings), dayType: dt };
  });
}

/** Attendance counts for the payroll month header (option 2 quick day view uses this too). */
export function countCodesForDay(
  date: string,
  workers: Worker[],
  entries: Pick<AttendanceEntry, "worker_id" | "date" | "code">[],
): { P: number; A: number; leaves: number; blank: number } {
  let P = 0, A = 0, leaves = 0, blank = 0;
  for (const w of workers) {
    if (!isEmployedOn(w, date)) continue;
    const code = entries.find((e) => e.worker_id === w.id && e.date === date)?.code;
    if (code === "P") P++;
    else if (code === "A") A++;
    else if (code) leaves++;
    else blank++;
  }
  return { P, A, leaves, blank };
}

export { dateRange };
