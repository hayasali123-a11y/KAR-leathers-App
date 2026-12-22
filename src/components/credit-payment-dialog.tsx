// CreditPaymentDialog: record a payment against an unpaid credit bill.
import React from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

interface CreditPaymentDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSaved?: (amount: number) => void;
}

export function CreditPaymentDialog({ open, onOpenChange, onSaved }: CreditPaymentDialogProps): React.JSX.Element {
  const [amount, setAmount] = React.useState("");

  const save = () => {
    const value = Number(amount);
    if (!value) return;
    onSaved?.(value);
    setAmount("");
    onOpenChange(false);
  };

  return (
    <div className="space-y-3">
      <div className="space-y-1">
        <Label htmlFor="amount">Amount paid</Label>
        <Input id="amount" inputMode="decimal" value={amount} onChange={(event) => setAmount(event.target.value)} />
      </div>
      <Button onClick={save}>Save payment</Button>
    </div>
  );
}

export default CreditPaymentDialog;
