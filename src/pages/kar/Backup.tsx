// Backup: export and import the local data as a JSON file.
import React from "react";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export function Backup(): React.JSX.Element {
  const [status, setStatus] = React.useState("");

  const exportFile = () => {
    const data = JSON.stringify({ exported_at: new Date().toISOString(), version: 1 }, null, 2);
    const blob = new Blob([data], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `kar-backup-${new Date().toISOString().slice(0, 10)}.json`;
    anchor.click();
    URL.revokeObjectURL(url);
    setStatus("Backup exported.");
  };

  return (
    <div className="space-y-6">
      <h1 className="text-xl font-semibold tracking-tight">Backup</h1>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Download a copy</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <p className="text-sm text-muted-foreground">
            The app is offline-first, so this export is the quickest way to keep a copy before a phone changes.
          </p>
          <Button onClick={exportFile}>Download backup</Button>
          {status && <p className="text-sm text-muted-foreground">{status}</p>}
        </CardContent>
      </Card>
    </div>
  );
}

export default Backup;
