// UpiQrPay: show a UPI QR code and let the user confirm a payment.
import React from "react";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

interface UpiQrPayProps {
  amount: number;
  onPaid?: (reference: string) => void;
}

export function UpiQrPay({ amount, onPaid }: UpiQrPayProps): React.JSX.Element {
  const [reference, setReference] = React.useState("");

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">UPI payment</CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        <p className="text-sm">Amount: {amount.toFixed(2)}</p>
        <div className="rounded-md border p-6 text-center text-sm text-muted-foreground">QR code goes here</div>
        <div className="space-y-1">
          <label className="text-sm" htmlFor="ref">Reference</label>
          <input id="ref" className="h-9 w-full rounded-md border border-input px-3 text-sm" value={reference} onChange={(event) => setReference(event.target.value)} />
        </div>
        <Button onClick={() => onPaid?.(reference)}>Mark paid</Button>
      </CardContent>
    </Card>
  );
}

export default UpiQrPay;
