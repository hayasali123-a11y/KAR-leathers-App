// Month/year setup for the factory suite.

export interface MonthSetup {
  year: number;
  month: number;
}

export function currentMonthSetup(): MonthSetup {
  const now = new Date();
  return { year: now.getFullYear(), month: now.getMonth() + 1 };
}

export function monthKey(year: number, month: number): string {
  return `${year}-${String(month).padStart(2, "0")}`;
}

export function monthLabel(year: number, month: number): string {
  return new Date(year, month - 1, 1).toLocaleDateString("en-GB", { month: "long", year: "numeric" });
}

export function previousMonth(year: number, month: number): MonthSetup {
  if (month === 1) return { year: year - 1, month: 12 };
  return { year, month: month - 1 };
}
