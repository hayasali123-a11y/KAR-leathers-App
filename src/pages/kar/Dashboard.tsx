// Dashboard for the factory suite: today's production and chemical use,
// the month's stock value and attendance hours.
import React from "react";

import { Link } from "@tanstack/react-router";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

interface Metric {
  label: string;
  value: string;
  hint: string;
}

export function Dashboard(): React.JSX.Element {
  const metrics: Metric[] = [
    { label: "Batches this month", value: "0", hint: "Nothing logged yet" },
    { label: "Chemicals issued", value: "0 kg / ltr", hint: "From the chemical ledger" },
    { label: "Stock value", value: "0", hint: "At last purchase cost" },
    { label: "Attendance hours", value: "0", hint: "Employees this month" },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold tracking-tight">Factory dashboard</h1>
        <p className="text-sm text-muted-foreground">Tannery process and chemical ledger, with the month's totals.</p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {metrics.map((metric) => (
          <Card key={metric.label}>
            <CardHeader>
              <CardTitle className="text-sm font-medium text-muted-foreground">{metric.label}</CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-2xl font-semibold tabular-nums">{metric.value}</p>
              <p className="mt-1 text-xs text-muted-foreground">{metric.hint}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Quick links</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-wrap gap-2 text-sm">
          <Link to="/app/kar/process" className="rounded-md border px-3 py-1.5">Process sheets</Link>
          <Link to="/app/kar/batches" className="rounded-md border px-3 py-1.5">Batches</Link>
          <Link to="/app/kar/ledger" className="rounded-md border px-3 py-1.5">Stock ledger</Link>
        </CardContent>
      </Card>
    </div>
  );
}

export default Dashboard;
