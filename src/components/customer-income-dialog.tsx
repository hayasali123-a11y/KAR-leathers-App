import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { writeOrQueue } from "@/lib/offline/sync";
import { today } from "@/lib/format";
import { ledgerCategories, rememberLedgerCategory } from "@/lib/ledger-categories";

export type LedgerCustomer = {
  id: string;
  name: string;
  phone?: string | null;
  town?: string | null;
};
export type CustomerIncomeEntry = {
  id: string;
  kind: "income";
  description: string;
  amount: number;
  payment_method: string;
  entry_date: string;
  category: string | null;
  vendor: string | null;
  notes: string | null;
  customer_id: string | null;
  customer_name: string | null;
  created_by?: string | null;
};

export function CustomerIncomeDialog({
  open,
  onOpenChange,
  customers,
  userId,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  customers: LedgerCustomer[];
  userId?: string;
  onSaved: (entry: CustomerIncomeEntry) => void;
}) {
  const blank = () => ({
    customerId: "",
    description: "",
    amount: "",
    date: today(),
    category: ledgerCategories("income")[0] ?? "Other income",
    customCategory: "",
    paymentMethod: "cash",
    notes: "",
  });
  const [f, setF] = useState(blank);
  const [customCategory, setCustomCategory] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (open) {
      setF(blank());
      setCustomCategory(false);
    }
  }, [open]);

  const sorted = useMemo(
    () => [...customers].sort((a, b) => a.name.localeCompare(b.name)),
    [customers],
  );
  const selected = customers.find((c) => c.id === f.customerId);
  const categories = ledgerCategories("income");

  const save = async () => {
    if (!f.customerId) return toast.error("Choose the customer receiving this income");
    if (!f.description.trim()) return toast.error("Description required");
    const amount = Number(f.amount);
    if (!Number.isFinite(amount) || amount <= 0)
      return toast.error("Enter an amount greater than zero");
    const category = customCategory ? f.customCategory.trim() : f.category;
    if (!category) return toast.error("Category required");
    if (customCategory) rememberLedgerCategory("income", category);

    setBusy(true);
    const entry: CustomerIncomeEntry = {
      id: crypto.randomUUID(),
      kind: "income",
      description: f.description.trim(),
      amount,
      payment_method: f.paymentMethod,
      entry_date: f.date,
      category,
      vendor: null,
      notes: f.notes.trim() || null,
      customer_id: selected!.id,
      customer_name: selected!.name,
      created_by: userId ?? null,
    };
    const online = await writeOrQueue({ kind: "insert", table: "expenses", payload: entry });
    onSaved(entry);
    toast.success(
      online
        ? `${selected!.name}'s income ledger updated`
        : "Saved offline — the customer ledger will sync when online",
    );
    setBusy(false);
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Record customer income</DialogTitle>
          <DialogDescription>
            Add income to one customer's account. Same-name customers remain separate.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <div>
            <Label>Customer *</Label>
            <Select value={f.customerId} onValueChange={(customerId) => setF({ ...f, customerId })}>
              <SelectTrigger>
                <SelectValue placeholder="Choose a customer" />
              </SelectTrigger>
              <SelectContent>
                {sorted.map((customer) => (
                  <SelectItem key={customer.id} value={customer.id}>
                    {customer.name}
                    {customer.phone
                      ? ` · ${customer.phone}`
                      : customer.town
                        ? ` · ${customer.town}`
                        : ""}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {selected && (
              <p className="mt-1 text-xs text-muted-foreground">
                This will appear under {selected.name} in Customer income.
              </p>
            )}
          </div>
          <div>
            <Label>Income description *</Label>
            <Input
              value={f.description}
              onChange={(e) => setF({ ...f, description: e.target.value })}
              placeholder="e.g. Advance payment, service payment, refund received"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label>Amount (₹) *</Label>
              <Input
                type="number"
                min="0.01"
                step="0.01"
                inputMode="decimal"
                value={f.amount}
                onChange={(e) => setF({ ...f, amount: e.target.value })}
              />
            </div>
            <div>
              <Label>Date *</Label>
              <Input
                type="date"
                value={f.date}
                onChange={(e) => setF({ ...f, date: e.target.value })}
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label>Category</Label>
              {customCategory ? (
                <div className="flex gap-1">
                  <Input
                    value={f.customCategory}
                    onChange={(e) => setF({ ...f, customCategory: e.target.value })}
                    placeholder="Custom category"
                  />
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    onClick={() => {
                      setCustomCategory(false);
                      setF({ ...f, customCategory: "" });
                    }}
                  >
                    ×
                  </Button>
                </div>
              ) : (
                <Select
                  value={f.category}
                  onValueChange={(value) =>
                    value === "__custom__"
                      ? setCustomCategory(true)
                      : setF({ ...f, category: value })
                  }
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {categories.map((category) => (
                      <SelectItem key={category} value={category}>
                        {category}
                      </SelectItem>
                    ))}
                    <SelectItem value="__custom__">+ Custom…</SelectItem>
                  </SelectContent>
                </Select>
              )}
            </div>
            <div>
              <Label>Payment method</Label>
              <Select
                value={f.paymentMethod}
                onValueChange={(paymentMethod) => setF({ ...f, paymentMethod })}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="cash">Cash</SelectItem>
                  <SelectItem value="card">Card</SelectItem>
                  <SelectItem value="upi">UPI</SelectItem>
                  <SelectItem value="bank">Bank transfer</SelectItem>
                  <SelectItem value="other">Other</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
          <div>
            <Label>Notes</Label>
            <Textarea
              rows={2}
              value={f.notes}
              onChange={(e) => setF({ ...f, notes: e.target.value })}
              placeholder="Reference or remarks"
            />
          </div>
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button onClick={() => void save()} disabled={busy || !customers.length}>
            {busy ? "Saving…" : "Add to customer ledger"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
