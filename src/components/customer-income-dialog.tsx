// CustomerIncomeDialog: record money a customer owes or pays.
import React from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

interface CustomerIncomeDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSaved?: (amount: number) => void;
}

export function CustomerIncomeDialog({ open, onOpenChange, onSaved }: CustomerIncomeDialogProps): React.JSX.Element {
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
        <Label htmlFor="amount">Amount</Label>
        <Input id="amount" inputMode="decimal" value={amount} onChange={(event) => setAmount(event.target.value)} />
      </div>
      <Button onClick={save}>Save</Button>
    </div>
  );
}

export default CustomerIncomeDialog;
