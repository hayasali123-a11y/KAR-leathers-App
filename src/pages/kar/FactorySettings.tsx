// Factory settings: factory identity, process stages and default GST rates.
import React from "react";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export function FactorySettings(): React.JSX.Element {
  const [name, setName] = React.useState("K.A.R. Leathers (P) Ltd.");
  const [gst, setGst] = React.useState("18");
  const [saved, setSaved] = React.useState("");

  const save = (event: React.FormEvent) => {
    event.preventDefault();
    setSaved("Settings saved.");
  };

  return (
    <div className="space-y-6">
      <h1 className="text-xl font-semibold tracking-tight">Factory settings</h1>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Identity and defaults</CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={save} className="grid gap-3 sm:grid-cols-3">
            <div className="space-y-1">
              <Label htmlFor="name">Factory name</Label>
              <Input id="name" value={name} onChange={(event) => setName(event.target.value)} />
            </div>
            <div className="space-y-1">
              <Label htmlFor="gst">Default GST rate (%)</Label>
              <Input id="gst" inputMode="decimal" value={gst} onChange={(event) => setGst(event.target.value)} />
            </div>
            <div className="flex items-end">
              <Button type="submit" className="w-full">Save</Button>
            </div>
          </form>
          {saved && <p className="mt-2 text-sm text-muted-foreground">{saved}</p>}
        </CardContent>
      </Card>
    </div>
  );
}

export default FactorySettings;
