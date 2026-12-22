// FIFO register: the stock layers a cost is drawn from, in date order.
import React from "react";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

interface Layer {
  id: string;
  item: string;
  date: string;
  quantity: number;
  unitCost: number;
}

export function FifoRegister(): React.JSX.Element {
  const [layers] = React.useState<Layer[]>([]);

  return (
    <div className="space-y-6">
      <h1 className="text-xl font-semibold tracking-tight">FIFO register</h1>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Stock layers, oldest first</CardTitle>
        </CardHeader>
        <CardContent>
          {layers.length === 0 ? (
            <p className="text-sm text-muted-foreground">No stock movements yet.</p>
          ) : (
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-muted-foreground">
                  <th className="py-2">Date</th>
                  <th className="py-2">Item</th>
                  <th className="py-2 text-right">Quantity</th>
                  <th className="py-2 text-right">Unit cost</th>
                </tr>
              </thead>
              <tbody>
                {[...layers]
                  .sort((a, b) => a.date.localeCompare(b.date))
                  .map((layer) => (
                    <tr key={layer.id} className="border-t">
                      <td className="py-2">{layer.date}</td>
                      <td className="py-2">{layer.item}</td>
                      <td className="py-2 text-right tabular-nums">{layer.quantity}</td>
                      <td className="py-2 text-right tabular-nums">{layer.unitCost}</td>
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

export default FifoRegister;
