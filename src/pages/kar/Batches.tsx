// Batches: the list of process batches with their stage and yield.
import React from "react";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

interface BatchRow {
  id: string;
  stage: string;
  date: string;
  quantity: number;
  output: number;
}

export function Batches(): React.JSX.Element {
  const [rows] = React.useState<BatchRow[]>([]);

  return (
    <div className="space-y-6">
      <h1 className="text-xl font-semibold tracking-tight">Batches</h1>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">All batches</CardTitle>
        </CardHeader>
        <CardContent>
          {rows.length === 0 ? (
            <p className="text-sm text-muted-foreground">No batches recorded. Add one on the Process Sheets page.</p>
          ) : (
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-muted-foreground">
                  <th className="py-2">Date</th>
                  <th className="py-2">Stage</th>
                  <th className="py-2 text-right">Input</th>
                  <th className="py-2 text-right">Output</th>
                  <th className="py-2 text-right">Yield %</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((batch) => (
                  <tr key={batch.id} className="border-t">
                    <td className="py-2">{batch.date}</td>
                    <td className="py-2 capitalize">{batch.stage}</td>
                    <td className="py-2 text-right tabular-nums">{batch.quantity}</td>
                    <td className="py-2 text-right tabular-nums">{batch.output}</td>
                    <td className="py-2 text-right tabular-nums">
                      {batch.quantity ? Math.round((batch.output / batch.quantity) * 100) : 0}%
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

export default Batches;
