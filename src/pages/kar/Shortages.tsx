// Shortages: stock expected but not yet available, by item and stage.
import React from "react";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

interface Shortage {
  item: string;
  stage: string;
  required: number;
  available: number;
  short: number;
}

const SHORTAGES: Shortage[] = [];

export function Shortages(): React.JSX.Element {
  const total = SHORTAGES.reduce((sum, row) => sum + row.short, 0);

  return (
    <div className="space-y-6">
      <h1 className="text-xl font-semibold tracking-tight">Shortages</h1>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Required stock not available</CardTitle>
        </CardHeader>
        <CardContent>
          {SHORTAGES.length === 0 ? (
            <p className="text-sm text-muted-foreground">No shortages.</p>
          ) : (
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-muted-foreground">
                  <th className="py-2">Item</th>
                  <th className="py-2">Stage</th>
                  <th className="py-2 text-right">Required</th>
                  <th className="py-2 text-right">Available</th>
                  <th className="py-2 text-right">Short</th>
                </tr>
              </thead>
              <tbody>
                {SHORTAGES.map((row) => (
                  <tr key={row.item + row.stage} className="border-t">
                    <td className="py-2">{row.item}</td>
                    <td className="py-2 capitalize">{row.stage}</td>
                    <td className="py-2 text-right tabular-nums">{row.required}</td>
                    <td className="py-2 text-right tabular-nums">{row.available}</td>
                    <td className="py-2 text-right tabular-nums">{row.short}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          <p className="mt-2 text-sm">Total short: {total}</p>
        </CardContent>
      </Card>
    </div>
  );
}

export default Shortages;
