// AutoBackupCard: shows the last backup and runs an export on demand.
import React from "react";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

interface AutoBackupCardProps {
  lastBackupAt?: string | null;
  onBackup?: () => void;
}

export function AutoBackupCard({ lastBackupAt, onBackup }: AutoBackupCardProps): React.JSX.Element {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Backup</CardTitle>
      </CardHeader>
      <CardContent className="space-y-2">
        <p className="text-sm text-muted-foreground">
          Last automatic backup: {lastBackupAt ? new Date(lastBackupAt).toLocaleString() : "never"}
        </p>
        <Button onClick={onBackup}>Back up now</Button>
      </CardContent>
    </Card>
  );
}

export default AutoBackupCard;
