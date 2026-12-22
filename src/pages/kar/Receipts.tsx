// Receipts: print a slip for a batch or a manual issue.
import React from "react";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export function Receipts(): React.JSX.Element {
  const [item, setItem] = React.useState("");
  const [quantity, setQuantity] = React.useState("");
  const [slip, setSlip] = React.useState("");

  const printSlip = () => {
    if (!item) return;
    const lines = [
      "K.A.R. Leathers (P) Ltd.",
      "Batch slip",
      `Item: ${item}`,
      `Quantity: ${quantity || "-"}`,
      `Date: ${new Date().toISOString().slice(0, 10)}`,
      "",
      "Thank you",
    ];
    const win = window.open("", "_blank");
    if (!win) return;
    win.document.write(`<pre>${lines.join("\n")}</pre>`);
    win.document.close();
    win.focus();
    win.print();
    setSlip(lines.join("\n"));
  };

  return (
    <div className="space-y-6">
      <h1 className="text-xl font-semibold tracking-tight">Receipts</h1>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Make a slip</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-3 sm:grid-cols-3">
          <div className="space-y-1">
            <Label htmlFor="item">Item</Label>
            <Input id="item" value={item} onChange={(event) => setItem(event.target.value)} />
          </div>
          <div className="space-y-1">
            <Label htmlFor="qty">Quantity</Label>
            <Input id="qty" inputMode="decimal" value={quantity} onChange={(event) => setQuantity(event.target.value)} />
          </div>
          <div className="flex items-end">
            <Button onClick={printSlip} className="w-full">Print slip</Button>
          </div>
        </CardContent>
      </Card>

      {slip && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Slip preview</CardTitle>
          </CardHeader>
          <CardContent>
            <pre className="whitespace-pre-wrap rounded-md border bg-muted/30 p-3 text-sm">{slip}</pre>
          </CardContent>
        </Card>
      )}
    </div>
  );
}

export default Receipts;
