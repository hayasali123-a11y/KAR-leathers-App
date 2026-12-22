// Tests for payroll calculations.
import { describe, expect, test } from "bun:test";

import { calculatePayroll, monthLaborCost } from "@/lib/kar/payroll";

const entry = {
  employee_id: "e1",
  days_present: 22,
  days_absent: 0,
  days_leave: 0,
  daily_wage: 1000,
  overtime_hours: 4,
  overtime_rate: 50,
  bonus: 500,
  deduction: 100,
};

describe("payroll", () => {
  test("net pay = base + overtime + bonus - deduction", () => {
    const summary = calculatePayroll(entry);
    expect(summary.gross).toBe(22600);
    expect(summary.net).toBe(22500);
  });

  test("month labor cost sums net pay", () => {
    expect(monthLaborCost([entry, { ...entry, employee_id: "e2", days_present: 10 }])).toBe(32500);
  });
});
