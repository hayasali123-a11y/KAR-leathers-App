// Usage: chemicals drawn for a batch or a recipe, with the rate and the cost.
import React from "react";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

interface UseLine {
  chemical: string;
  quantity: number;
  unit: string;
  rate: number;
}

const LINES: UseLine[] = [];

export function Usage(): React.JSX.Element {
  const [batch, setBatch] = React.useState("");
  const total = LINES.reduce((sum, line) => sum + line.quantity * line.rate, 0);

  return (
    <div className="space-y-6">
      <h1 className="text-xl font-semibold tracking-tight">Chemical usage</h1>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">For batch {batch || "-"}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="space-y-1 sm:w-48">
            <Label htmlFor="b">Batch</Label>
            <Input id="b" value={batch} onChange={(event) => setBatch(event.target.value)} />
          </div>
          {LINES.length === 0 ? (
            <p className="text-sm text-muted-foreground">No usage recorded.</p>
          ) : (
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-muted-foreground">
                  <th className="py-2">Chemical</th>
                  <th className="py-2 text-right">Quantity</th>
                  <th className="py-2 text-right">Rate</th>
                  <th className="py-2 text-right">Cost</th>
                </tr>
              </thead>
              <tbody>
                {LINES.map((line) => (
                  <tr key={line.chemical} className="border-t">
                    <td className="py-2">{line.chemical}</td>
                    <td className="py-2 text-right tabular-nums">{line.quantity} {line.unit}</td>
                    <td className="py-2 text-right tabular-nums">{line.rate}</td>
                    <td className="py-2 text-right tabular-nums">{(line.quantity * line.rate).toFixed(2)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          <p className="text-sm">Total cost: {total.toFixed(2)}</p>
        </CardContent>
      </Card>
    </div>
  );
}

export default Usage;
