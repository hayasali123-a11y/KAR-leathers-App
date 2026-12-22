// Date helpers. Dates are ISO strings (yyyy-mm-dd); this module parses and
// formats them without relying on the browser's locale.

export function todayISO(): string {
  return new Date().toISOString().slice(0, 10);
}

export function parseISO(value: string): Date {
  return new Date(`${value}T00:00:00`);
}

export function toISO(date: Date): string {
  return date.toISOString().slice(0, 10);
}

export function addDays(value: string, days: number): string {
  const date = parseISO(value);
  date.setDate(date.getDate() + days);
  return toISO(date);
}

export function monthStart(year: number, month: number): string {
  return `${year}-${String(month).padStart(2, "0")}-01`;
}

export function monthEnd(year: number, month: number): string {
  return toISO(new Date(year, month, 0));
}

export function monthLabel(year: number, month: number): string {
  return new Date(year, month - 1, 1).toLocaleDateString("en-GB", { month: "long", year: "numeric" });
}

export function isSameMonth(value: string, year: number, month: number): boolean {
  return value.slice(0, 7) === `${year}-${String(month).padStart(2, "0")}`;
}

export function daysInMonth(year: number, month: number): number {
  return new Date(year, month, 0).getDate();
}
