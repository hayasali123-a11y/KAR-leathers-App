// Payroll calculations for the TN factories module.
export interface PayrollEntry {
  employee_id: string;
  days_present: number;
  days_absent: number;
  days_leave: number;
  daily_wage: number;
  overtime_hours: number;
  overtime_rate: number;
  bonus: number;
  deduction: number;
}

export interface PayrollSummary {
  gross: number;
  overtime: number;
  bonus: number;
  deduction: number;
  net: number;
}

function rupee(value: number): number {
  return Math.round((Number(value) || 0) * 100) / 100;
}

export function calculatePayroll(entry: PayrollEntry): PayrollSummary {
  const base = entry.days_present * entry.daily_wage;
  const overtime = entry.overtime_hours * entry.overtime_rate;
  const bonus = Number(entry.bonus || 0);
  const deduction = Number(entry.deduction || 0);
  const gross = rupee(base + overtime + bonus);
  const net = rupee(gross - deduction);
  return { gross, overtime: rupee(overtime), bonus: rupee(bonus), deduction: rupee(deduction), net };
}

export function monthLaborCost(entries: PayrollEntry[]): number {
  return rupee(entries.reduce((total, entry) => total + calculatePayroll(entry).net, 0));
}
