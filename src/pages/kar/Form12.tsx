// Form 12: the TN factory monthly return for employees.
import React from "react";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

const EMPLOYERS = [
  { name: "Tannery process operations", headcount: 12 },
  { name: "Chemical store", headcount: 3 },
  { name: "Finishing unit", headcount: 8 },
];

export function Form12(): React.JSX.Element {
  const [year, setYear] = React.useState(Number(new Date().getFullYear()));

  const total = EMPLOYERS.reduce((sum, employer) => sum + employer.headcount, 0);

  return (
    <div className="space-y-6">
      <h1 className="text-xl font-semibold tracking-tight">Form 12</h1>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Monthly return, {year}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="space-y-1 sm:w-40">
            <Label htmlFor="y">Year</Label>
            <Input id="y" type="number" value={year} onChange={(event) => setYear(Number(event.target.value))} />
          </div>
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-muted-foreground">
                <th className="py-2">Unit</th>
                <th className="py-2 text-right">Employees</th>
              </tr>
            </thead>
            <tbody>
              {EMPLOYERS.map((employer) => (
                <tr key={employer.name} className="border-t">
                  <td className="py-2">{employer.name}</td>
                  <td className="py-2 text-right tabular-nums">{employer.headcount}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="text-sm">Total headcount: {total}</p>
        </CardContent>
      </Card>
    </div>
  );
}

export default Form12;
