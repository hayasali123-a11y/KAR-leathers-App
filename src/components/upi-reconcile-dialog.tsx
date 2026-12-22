// UpiReconcileDialog: match a bank or UPI transaction to an invoice.
import React from "react";

import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";

interface UpiReconcileDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onReconciled?: (invoiceId: string) => void;
}

export function UpiReconcileDialog({ onReconciled }: UpiReconcileDialogProps): React.JSX.Element {
  const [invoiceId, setInvoiceId] = React.useState("");

  return (
    <div className="space-y-3">
      <div className="space-y-1">
        <Label htmlFor="invoice">Invoice</Label>
        <input id="invoice" className="h-9 w-full rounded-md border border-input px-3 text-sm" value={invoiceId} onChange={(event) => setInvoiceId(event.target.value)} />
      </div>
      <Button onClick={() => onReconciled?.(invoiceId)}>Reconcile</Button>
    </div>
  );
}

export default UpiReconcileDialog;
