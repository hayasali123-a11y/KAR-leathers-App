// Payroll: the monthly wage sheet, with per-employee net pay and the month total.
import React from "react";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

interface EmployeeRow {
  id: string;
  name: string;
  days_present: number;
  daily_wage: number;
  overtime_hours: number;
  overtime_rate: number;
  bonus: number;
  deduction: number;
  net: number;
}

const ROWS: EmployeeRow[] = [];

function rupees(value: number): string {
  return value.toLocaleString("en-IN", { maximumFractionDigits: 2 });
}

export function Payroll(): React.JSX.Element {
  const [month, setMonth] = React.useState(new Date().toISOString().slice(0, 7));
  const total = ROWS.reduce((sum, row) => sum + row.net, 0);

  return (
    <div className="space-y-6">
      <h1 className="text-xl font-semibold tracking-tight">Payroll</h1>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Wage sheet, {month}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="space-y-1 sm:w-48">
            <Label htmlFor="m">Month</Label>
            <Input id="m" type="month" value={month} onChange={(event) => setMonth(event.target.value)} />
          </div>
          {ROWS.length === 0 ? (
            <p className="text-sm text-muted-foreground">No employees with attendance for this month.</p>
          ) : (
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-muted-foreground">
                  <th className="py-2">Employee</th>
                  <th className="py-2 text-right">Days</th>
                  <th className="py-2 text-right">Overtime</th>
                  <th className="py-2 text-right">Deduction</th>
                  <th className="py-2 text-right">Net</th>
                </tr>
              </thead>
              <tbody>
                {ROWS.map((row) => (
                  <tr key={row.id} className="border-t">
                    <td className="py-2">{row.name}</td>
                    <td className="py-2 text-right tabular-nums">{row.days_present}</td>
                    <td className="py-2 text-right tabular-nums">{row.overtime_hours} h</td>
                    <td className="py-2 text-right tabular-nums">{rupees(row.deduction)}</td>
                    <td className="py-2 text-right tabular-nums">{rupees(row.net)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          <p className="text-sm">Month total: {rupees(total)}</p>
        </CardContent>
      </Card>
    </div>
  );
}

export default Payroll;
