// Form 25: the TN factory statement of stock and production.
import React from "react";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

const STOCK = [
  { item: "Raw hides", opening: 0, purchases: 0, issues: 0, closing: 0 },
  { item: "Wet hides", opening: 0, purchases: 0, issues: 0, closing: 0 },
  { item: "Tanning liquor", opening: 0, purchases: 0, issues: 0, closing: 0 },
];

export function Form25(): React.JSX.Element {
  const total = STOCK.reduce((sum, row) => sum + row.closing, 0);

  return (
    <div className="space-y-6">
      <h1 className="text-xl font-semibold tracking-tight">Form 25 — stock and production</h1>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Statement of stock</CardTitle>
        </CardHeader>
        <CardContent>
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-muted-foreground">
                <th className="py-2">Item</th>
                <th className="py-2 text-right">Opening</th>
                <th className="py-2 text-right">Purchases</th>
                <th className="py-2 text-right">Issues</th>
                <th className="py-2 text-right">Closing</th>
              </tr>
            </thead>
            <tbody>
              {STOCK.map((row) => (
                <tr key={row.item} className="border-t">
                  <td className="py-2">{row.item}</td>
                  <td className="py-2 text-right tabular-nums">{row.opening}</td>
                  <td className="py-2 text-right tabular-nums">{row.purchases}</td>
                  <td className="py-2 text-right tabular-nums">{row.issues}</td>
                  <td className="py-2 text-right tabular-nums">{row.closing}</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="border-t font-medium">
                <td className="py-2">Total closing</td>
                <td className="py-2" colSpan={3} />
                <td className="py-2 text-right tabular-nums">{total}</td>
              </tr>
            </tfoot>
          </table>
        </CardContent>
      </Card>
    </div>
  );
}

export default Form25;
