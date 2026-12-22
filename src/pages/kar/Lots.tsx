// Lots: the grouping of batches and soaks into a leather lot.
import React from "react";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

interface Lot {
  id: string;
  name: string;
  batches: number;
  quantity: number;
}

export function Lots(): React.JSX.Element {
  const [lots] = React.useState<Lot[]>([]);

  return (
    <div className="space-y-6">
      <h1 className="text-xl font-semibold tracking-tight">Lots</h1>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Lots</CardTitle>
        </CardHeader>
        <CardContent>
          {lots.length === 0 ? (
            <p className="text-sm text-muted-foreground">No lots yet. Lots are created from batches once a process is finished.</p>
          ) : (
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-muted-foreground">
                  <th className="py-2">Name</th>
                  <th className="py-2 text-right">Batches</th>
                  <th className="py-2 text-right">Quantity</th>
                </tr>
              </thead>
              <tbody>
                {lots.map((lot) => (
                  <tr key={lot.id} className="border-t">
                    <td className="py-2">{lot.name}</td>
                    <td className="py-2 text-right tabular-nums">{lot.batches}</td>
                    <td className="py-2 text-right tabular-nums">{lot.quantity}</td>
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

export default Lots;
