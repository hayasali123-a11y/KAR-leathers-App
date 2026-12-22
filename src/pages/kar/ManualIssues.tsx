// Manual issues: stock taken out for an order, a wastage or a sample.
import React from "react";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

interface Issue {
  id: number;
  item: string;
  quantity: number;
  reason: string;
}

export function ManualIssues(): React.JSX.Element {
  const [item, setItem] = React.useState("");
  const [quantity, setQuantity] = React.useState("");
  const [reason, setReason] = React.useState("sample");
  const [rows, setRows] = React.useState<Issue[]>([]);
  const nextId = React.useRef(0);

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    if (!item || !Number(quantity)) return;
    setRows((current) => [...current, { id: ++nextId.current, item, quantity: Number(quantity), reason }]);
    setItem("");
    setQuantity("");
  };

  return (
    <div className="space-y-6">
      <h1 className="text-xl font-semibold tracking-tight">Manual issues</h1>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Take stock out</CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={submit} className="grid gap-3 sm:grid-cols-4">
            <div className="space-y-1">
              <Label htmlFor="item">Item</Label>
              <Input id="item" value={item} onChange={(event) => setItem(event.target.value)} />
            </div>
            <div className="space-y-1">
              <Label htmlFor="qty">Quantity</Label>
              <Input id="qty" inputMode="decimal" value={quantity} onChange={(event) => setQuantity(event.target.value)} />
            </div>
            <div className="space-y-1">
              <Label htmlFor="reason">Reason</Label>
              <select id="reason" value={reason} onChange={(event) => setReason(event.target.value)} className="h-9 w-full rounded-md border border-input bg-transparent px-3 text-sm">
                <option value="sample">Sample</option>
                <option value="wastage">Wastage</option>
                <option value="order">Order</option>
                <option value="adjustment">Adjustment</option>
              </select>
            </div>
            <div className="flex items-end">
              <Button type="submit" className="w-full">Issue</Button>
            </div>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Issues</CardTitle>
        </CardHeader>
        <CardContent className="text-sm">
          {rows.length === 0 ? (
            <p className="text-muted-foreground">No issues recorded.</p>
          ) : (
            <ul className="space-y-1">
              {rows.map((row) => (
                <li key={row.id}>
                  {row.item} · {row.quantity} · {row.reason}
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

export default ManualIssues;
