// Formatting helpers: money, numbers and dates.
export function money(value: number): string {
  return Number(value || 0).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

export function number(value: number, digits = 0): string {
  return Number(value || 0).toLocaleString("en-IN", { maximumFractionDigits: digits });
}

export function date(value: string): string {
  if (!value) return "-";
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return value;
  return parsed.toLocaleDateString("en-GB");
}

export function percent(value: number): string {
  return `${Math.round(Number(value) || 0)}%`;
}
