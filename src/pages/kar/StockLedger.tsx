// Stock ledger: every movement (opening, purchase, issue, wastage, adjustment).
import React from "react";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

interface Movement {
  id: string;
  item: string;
  date: string;
  kind: string;
  quantity: number;
  unitCost: number;
}

export function StockLedger(): React.JSX.Element {
  const [movements] = React.useState<Movement[]>([]);
  const total = movements.reduce((sum, movement) => sum + movement.quantity * movement.unitCost, 0);

  return (
    <div className="space-y-6">
      <h1 className="text-xl font-semibold tracking-tight">Stock ledger</h1>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Movements</CardTitle>
        </CardHeader>
        <CardContent>
          {movements.length === 0 ? (
            <p className="text-sm text-muted-foreground">No movements recorded.</p>
          ) : (
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-muted-foreground">
                  <th className="py-2">Date</th>
                  <th className="py-2">Item</th>
                  <th className="py-2">Kind</th>
                  <th className="py-2 text-right">Quantity</th>
                  <th className="py-2 text-right">Value</th>
                </tr>
              </thead>
              <tbody>
                {movements.map((movement) => (
                  <tr key={movement.id} className="border-t">
                    <td className="py-2">{movement.date}</td>
                    <td className="py-2">{movement.item}</td>
                    <td className="py-2 capitalize">{movement.kind}</td>
                    <td className="py-2 text-right tabular-nums">{movement.quantity}</td>
                    <td className="py-2 text-right tabular-nums">{(movement.quantity * movement.unitCost).toFixed(2)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          <p className="mt-3 text-sm">Total at cost: {total.toFixed(2)}</p>
        </CardContent>
      </Card>
    </div>
  );
}

export default StockLedger;
