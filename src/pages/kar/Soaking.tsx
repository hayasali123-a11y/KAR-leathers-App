// Soaking: the raw hide prep step and the water and lime used.
import React from "react";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

interface SoakEntry {
  id: number;
  date: string;
  quantity: number;
  water: number;
  lime: number;
}

export function Soaking(): React.JSX.Element {
  const [rows, setRows] = React.useState<SoakEntry[]>([]);
  const [quantity, setQuantity] = React.useState("");
  const [water, setWater] = React.useState("");
  const [lime, setLime] = React.useState("");
  const nextId = React.useRef(0);

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    if (!Number(quantity)) return;
    const id = ++nextId.current;
    setRows((current) => [...current, { id, date: new Date().toISOString().slice(0, 10), quantity: Number(quantity), water: Number(water) || 0, lime: Number(lime) || 0 }]);
    setQuantity("");
    setWater("");
    setLime("");
  };

  const totals = rows.reduce(
    (acc, row) => ({ qty: acc.qty + row.quantity, water: acc.water + row.water, lime: acc.lime + row.lime }),
    { qty: 0, water: 0, lime: 0 },
  );

  return (
    <div className="space-y-6">
      <h1 className="text-xl font-semibold tracking-tight">Soaking</h1>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Record a soak</CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={submit} className="grid gap-3 sm:grid-cols-4">
            <div className="space-y-1">
              <Label htmlFor="qty">Hides (kg)</Label>
              <Input id="qty" inputMode="decimal" value={quantity} onChange={(event) => setQuantity(event.target.value)} />
            </div>
            <div className="space-y-1">
              <Label htmlFor="water">Water (ltr)</Label>
              <Input id="water" inputMode="decimal" value={water} onChange={(event) => setWater(event.target.value)} />
            </div>
            <div className="space-y-1">
              <Label htmlFor="lime">Lime (kg)</Label>
              <Input id="lime" inputMode="decimal" value={lime} onChange={(event) => setLime(event.target.value)} />
            </div>
            <div className="flex items-end">
              <button type="submit" className="h-9 w-full rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground">Add soak</button>
            </div>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Soak entries</CardTitle>
        </CardHeader>
        <CardContent className="text-sm">
          <p>Hides: {totals.qty} kg · Water: {totals.water} ltr · Lime: {totals.lime} kg</p>
          {rows.length === 0 && <p className="mt-2 text-muted-foreground">No soak entries yet.</p>}
        </CardContent>
      </Card>
    </div>
  );
}

export default Soaking;
