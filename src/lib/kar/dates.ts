/** Date helpers. All dates are ISO strings yyyy-mm-dd and are handled in local time. */
import type { Holiday, OpDateField } from "./types";

export const pad2 = (n: number) => String(n).padStart(2, "0");

export function isoOf(d: Date): string {
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

export function parseISO(iso: string): Date {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, (m || 1) - 1, d || 1, 12, 0, 0, 0);
}

export function isISO(s: unknown): s is string {
  return typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s);
}

export function todayISO(): string {
  return isoOf(new Date());
}

export function addDays(iso: string, n: number): string {
  const d = parseISO(iso);
  d.setDate(d.getDate() + n);
  return isoOf(d);
}

/** 0 = Sunday … 6 = Saturday */
export function dow(iso: string): number {
  return parseISO(iso).getDay();
}

/** dd-mm-yyyy for display. Empty stays empty. */
export function fmtDate(iso: string | null | undefined): string {
  if (!iso || !isISO(iso)) return iso ?? "";
  const [y, m, d] = iso.split("-");
  return `${d}-${m}-${y}`;
}

export function monthOf(iso: string): string {
  return iso.slice(0, 7);
}

export function todayMonth(): string {
  return todayISO().slice(0, 7);
}

export function isMonth(m: string): boolean {
  return typeof m === "string" && /^\d{4}-\d{2}$/.test(m);
}

export function monthStart(month: string): string {
  return `${month}-01`;
}

export function daysInMonth(month: string): number {
  const [y, m] = month.split("-").map(Number);
  return new Date(y, m, 0).getDate();
}

export function monthEnd(month: string): string {
  return `${month}-${pad2(daysInMonth(month))}`;
}

export function monthDays(month: string): string[] {
  const n = daysInMonth(month);
  return Array.from({ length: n }, (_, i) => `${month}-${pad2(i + 1)}`);
}

export function addMonths(month: string, n: number): string {
  const [y, m] = month.split("-").map(Number);
  const d = new Date(y, m - 1 + n, 1);
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}`;
}

export function prevMonth(month: string): string {
  return addMonths(month, -1);
}

export function monthLabel(month: string): string {
  if (!isMonth(month)) return month;
  const [y, m] = month.split("-").map(Number);
  const names = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
  return `${names[m - 1]} ${y}`;
}

export const WEEKDAY_SHORT = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
export const WEEKDAY_LONG = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

export function weekdayName(iso: string): string {
  return WEEKDAY_LONG[dow(iso)];
}

/** Months between two months (inclusive of both). */
export function monthRange(from: string, to: string): string[] {
  const out: string[] = [];
  let m = from;
  for (let i = 0; i < 600 && m <= to; i++) {
    out.push(m);
    m = addMonths(m, 1);
  }
  return out;
}

/** Dates between two ISO dates (inclusive). */
export function dateRange(from: string, to: string): string[] {
  const out: string[] = [];
  let d = from;
  for (let i = 0; i < 4000 && d <= to; i++) {
    out.push(d);
    d = addDays(d, 1);
  }
  return out;
}

/* ----------------------- working days (Module A) ----------------------- */

export type HolidayLike = Pick<Holiday, "date" | "skip">;

export function isHoliday(date: string, holidays: HolidayLike[]): boolean {
  return holidays.some((h) => h.date === date && h.skip !== false);
}

/** Working day = not Sunday and not a holiday row with Skip = Y. */
export function isWorkingDay(date: string, holidays: HolidayLike[]): boolean {
  return dow(date) !== 0 && !isHoliday(date, holidays);
}

/** Next working day strictly after `date`. */
export function nextWorkingDay(date: string, holidays: HolidayLike[]): string {
  let d = addDays(date, 1);
  for (let i = 0; i < 400 && !isWorkingDay(d, holidays); i++) d = addDays(d, 1);
  return d;
}

/** Add `n` working days to `date` (n = 1 gives the next working day). */
export function addWorkingDays(date: string, n: number, holidays: HolidayLike[]): string {
  let d = date;
  let left = Math.max(0, Math.floor(n));
  let guard = 0;
  while (left > 0 && guard < 4000) {
    d = addDays(d, 1);
    guard++;
    if (isWorkingDay(d, holidays)) left--;
  }
  return d;
}

/** Operation date overrides stored on a batch (null = auto). */
export type OpOverrides = Partial<Record<OpDateField, string | null | undefined>>;

export interface AutoDates {
  soak_date: string;
  pasting_date: string;
  liming_date: string;
  reliming_date: string;
  deliming_date: string;
  washing_date: string;
  pickling_date: string;
  tanning_date: string;
  myrobing_date: string;
  oiling_date: string;
}

/**
 * Auto operation dates for a batch from its soaking date.
 * Pasting = soak date; Liming = next working day after pasting; Re-Liming = Liming;
 * De-Liming = 6 working days after soaking (never before liming); Washing = next working
 * day after de-liming; Pickling = Washing; Tanning / Myrobing / Oiling = each the next
 * working day after the previous one. A typed override feeds the next stage.
 */
export function computeAutoDates(soakDate: string, holidays: HolidayLike[], overrides: OpOverrides = {}): AutoDates {
  const pasting = overrides.pasting_date || soakDate;
  const limingAuto = nextWorkingDay(pasting, holidays);
  const liming = overrides.liming_date || limingAuto;
  const reliming = overrides.reliming_date || liming;
  const delay = addWorkingDays(soakDate, 6, holidays);
  const delimingAuto = delay > liming ? delay : liming;
  const deliming = overrides.deliming_date || delimingAuto;
  const washingAuto = nextWorkingDay(deliming, holidays);
  const washing = overrides.washing_date || washingAuto;
  const pickling = overrides.pickling_date || washing;
  const tanningAuto = nextWorkingDay(pickling, holidays);
  const tanning = overrides.tanning_date || tanningAuto;
  const myrobingAuto = nextWorkingDay(tanning, holidays);
  const myrobing = overrides.myrobing_date || myrobingAuto;
  const oilingAuto = nextWorkingDay(myrobing, holidays);
  const oiling = overrides.oiling_date || oilingAuto;
  return {
    soak_date: soakDate,
    pasting_date: pasting,
    liming_date: liming,
    reliming_date: reliming,
    deliming_date: deliming,
    washing_date: washing,
    pickling_date: pickling,
    tanning_date: tanning,
    myrobing_date: myrobing,
    oiling_date: oiling,
  };
}

/** Effective stage date for a batch, taking overrides into account. */
export function stageDate(batch: { date: string } & OpOverrides, stage: string, holidays: HolidayLike[]): string {
  const a = computeAutoDates(batch.date, holidays, batch);
  const key = `${stage}_date`;
  return (a as unknown as Record<string, string>)[key] ?? "";
}

/* ------------------------- wage weeks (Module B) ------------------------- */

export interface WageWeek {
  week: number;
  start: string;
  end: string;
  /** Days of this week that fall inside the month, in order. */
  days: string[];
}

/**
 * Wage weeks run from `weekStartDay` for 7 days. The first week starts on or before
 * the 1st of the month. Only weeks that touch the month are returned (max 6).
 */
export function buildWageWeeks(month: string, weekStartDay = 6): WageWeek[] {
  const first = monthStart(month);
  const end = monthEnd(month);
  const diff = (dow(first) - weekStartDay + 7) % 7;
  let start = addDays(first, -diff);
  const weeks: WageWeek[] = [];
  for (let i = 0; i < 6 && start <= end; i++) {
    const wEnd = addDays(start, 6);
    const days = dateRange(start, wEnd).filter((d) => d >= first && d <= end);
    weeks.push({ week: i + 1, start, end: wEnd, days });
    start = addDays(start, 7);
  }
  return weeks;
}

/** Wage week number (1..6) that contains `date` in `month`. */
export function wageWeekNumber(date: string, month: string, weekStartDay = 6): number {
  const weeks = buildWageWeeks(month, weekStartDay);
  const hit = weeks.find((w) => w.days.includes(date));
  return hit?.week ?? 0;
}

/** First week start for a month (on or before the 1st). */
export function firstWeekStart(month: string, weekStartDay = 6): string {
  return buildWageWeeks(month, weekStartDay)[0]?.start ?? monthStart(month);
}
