// Process sheets: one record per batch (stage, input and output quantity).
import React from "react";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

import { PROCESS_STAGES } from "@/lib/kar/codes";

interface Draft {
  stage: string;
  quantity: string;
  output: string;
}

const emptyDraft: Draft = { stage: PROCESS_STAGES[0], quantity: "", output: "" };

export function ProcessSheets(): React.JSX.Element {
  const [draft, setDraft] = React.useState<Draft>(emptyDraft);
  const [rows, setRows] = React.useState<Array<{ id: number; stage: string; quantity: number; output: number }>>([]);
  const nextId = React.useRef(0);

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    const quantity = Number(draft.quantity);
    const output = Number(draft.output);
    if (!quantity) return;
    const id = ++nextId.current;
    setRows((current) => [...current, { id, stage: draft.stage, quantity, output: output || 0 }]);
    setDraft(emptyDraft);
  };

  return (
    <div className="space-y-6">
      <h1 className="text-xl font-semibold tracking-tight">Process sheets</h1>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">New batch</CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={submit} className="grid gap-3 sm:grid-cols-4">
            <div className="space-y-1">
              <Label htmlFor="stage">Process stage</Label>
              <Select value={draft.stage} onValueChange={(value) => setDraft((current) => ({ ...current, stage: value }))}>
                <SelectTrigger id="stage"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {PROCESS_STAGES.map((stage) => (
                    <SelectItem key={stage} value={stage}>{stage}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <Label htmlFor="qty">Input quantity</Label>
              <Input id="qty" inputMode="decimal" value={draft.quantity} onChange={(event) => setDraft((current) => ({ ...current, quantity: event.target.value }))} />
            </div>
            <div className="space-y-1">
              <Label htmlFor="out">Output quantity</Label>
              <Input id="out" inputMode="decimal" value={draft.output} onChange={(event) => setDraft((current) => ({ ...current, output: event.target.value }))} />
            </div>
            <div className="flex items-end">
              <Button type="submit" className="w-full">Add batch</Button>
            </div>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Batches this month</CardTitle>
        </CardHeader>
        <CardContent>
          {rows.length === 0 ? (
            <p className="text-sm text-muted-foreground">No batches recorded yet.</p>
          ) : (
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-muted-foreground">
                  <th className="py-2">Stage</th>
                  <th className="py-2 text-right">Input</th>
                  <th className="py-2 text-right">Output</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={row.id} className="border-t">
                    <td className="py-2 capitalize">{row.stage}</td>
                    <td className="py-2 text-right tabular-nums">{row.quantity}</td>
                    <td className="py-2 text-right tabular-nums">{row.output}</td>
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

export default ProcessSheets;
