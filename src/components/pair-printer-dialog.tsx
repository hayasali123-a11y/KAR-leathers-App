// Pair printer dialog: asks for the Bluetooth device and stores its name.
import React from "react";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

interface PairPrinterDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onPaired?: (deviceName: string) => void;
}

export function PairPrinterDialog({ open, onOpenChange, onPaired }: PairPrinterDialogProps): React.JSX.Element {
  const [status, setStatus] = React.useState("");

  const pair = async () => {
    if (!("bluetooth" in navigator)) {
      setStatus("Bluetooth is not available on this device.");
      return;
    }
    try {
      const device = await (navigator as unknown as { bluetooth: { requestDevice: (options: { acceptAllDevices?: boolean }) => Promise<{ name?: string }> } }).bluetooth.requestDevice({ acceptAllDevices: true });
      onPaired?.(device.name ?? "Thermal printer");
      setStatus("Printer paired.");
      onOpenChange(false);
    } catch {
      setStatus("No device selected.");
    }
  };

  return (
    <>
      <Button variant="outline" onClick={() => onOpenChange(true)}>Pair printer</Button>
      {open && (
        <div className="fixed inset-0 z-50 bg-black/50 p-4" onClick={() => onOpenChange(false)}>
          <div className="mx-auto mt-16 max-w-sm rounded-lg bg-background p-4 shadow-lg" onClick={(event) => event.stopPropagation()}>
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Pair a printer</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                <Button onClick={pair} className="w-full">Choose device</Button>
                {status && <p className="text-sm text-muted-foreground">{status}</p>}
              </CardContent>
            </Card>
          </div>
        </div>
      )}
    </>
  );
}

export default PairPrinterDialog;
