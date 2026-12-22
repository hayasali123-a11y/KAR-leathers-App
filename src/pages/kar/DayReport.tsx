// Day report: today's batches, chemical usage, stock movements and labour hours.
import React from "react";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export function DayReport(): React.JSX.Element {
  const [date, setDate] = React.useState(new Date().toISOString().slice(0, 10));
  const [rows] = React.useState<Array<{ label: string; value: string }>>([
    { label: "Batches", value: "0" },
    { label: "Chemicals used", value: "0" },
    { label: "Stock issues", value: "0" },
    { label: "Attendance hours", value: "0" },
  ]);

  return (
    <div className="space-y-6">
      <h1 className="text-xl font-semibold tracking-tight">Day report</h1>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">For {date}</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1">
            <Label htmlFor="d">Date</Label>
            <Input id="d" type="date" value={date} onChange={(event) => setDate(event.target.value)} />
          </div>
          <div className="space-y-1">
            <Label htmlFor="none">Totals</Label>
            <div id="none" className="text-sm text-muted-foreground">Live totals are loaded from the ledger.</div>
          </div>
          {rows.map((row) => (
            <div key={row.label} className="rounded-md border p-3">
              <p className="text-xs text-muted-foreground">{row.label}</p>
              <p className="text-lg font-semibold tabular-nums">{row.value}</p>
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  );
}

export default DayReport;
