// Form 15: the TN factory monthly statement of wages.
import React from "react";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

interface Row {
  employee: string;
  days: number;
  amount: number;
}

const ROWS: Row[] = [];

export function Form15(): React.JSX.Element {
  const total = ROWS.reduce((sum, row) => sum + row.amount, 0);

  return (
    <div className="space-y-6">
      <h1 className="text-xl font-semibold tracking-tight">Form 15 — wages</h1>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Statement of wages</CardTitle>
        </CardHeader>
        <CardContent>
          {ROWS.length === 0 ? (
            <p className="text-sm text-muted-foreground">No wage records for this month.</p>
          ) : (
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-muted-foreground">
                  <th className="py-2">Employee</th>
                  <th className="py-2 text-right">Days</th>
                  <th className="py-2 text-right">Amount</th>
                </tr>
              </thead>
              <tbody>
                {ROWS.map((row) => (
                  <tr key={row.employee} className="border-t">
                    <td className="py-2">{row.employee}</td>
                    <td className="py-2 text-right tabular-nums">{row.days}</td>
                    <td className="py-2 text-right tabular-nums">{row.amount}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          <p className="mt-2 text-sm">Total wages: {total}</p>
        </CardContent>
      </Card>
    </div>
  );
}

export default Form15;
