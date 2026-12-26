import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { toast } from "sonner";
import { money, today, dayToIso, isBankMethod } from "@/lib/format";
import { updateOneOrQueue, writeOrQueue } from "@/lib/offline/sync";
import { useSession } from "@/lib/auth-hooks";
import { billNo } from "@/lib/print/tickets";
import { isCreditSale, saleDue, salePaidAmount, type SaleMoney } from "@/lib/credit-sales";

export type CreditBill = SaleMoney & {
  id: string;
  total: number;
  created_at: string;
  payment_status?: string | null;
  amount_paid?: number | string | null;
  customer_id?: string | null;
  customer_name?: string | null;
};

/**
 * Collect a full or part payment against a credit bill.
 * The money is booked as income on the chosen day, with the method chosen, and
 * the bill's paid amount / status are updated together.
 */
export function CreditPaymentDialog({ sale, onOpenChange, onPaid }: {
  sale: CreditBill | null;
  onOpenChange: (v: boolean) => void;
  onPaid: (sale: CreditBill) => void;
}) {
  const { user } = useSession();
  const [method, setMethod] = useState("cash");
  const [amount, setAmount] = useState("");
  const [paidOn, setPaidOn] = useState(today());
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (sale) {
      setMethod("cash");
      const due = saleDue(sale);
      setAmount(String(due > 0 ? due : sale.total));
      setPaidOn(today());
      setNote("");
    }
  }, [sale]);

  if (!sale) return null;
  const due = saleDue(sale);
  const alreadyPaid = salePaidAmount(sale);

  const confirm = async () => {
    const amt = Math.round((Number(amount) || 0) * 100) / 100;
    if (!Number.isFinite(amt) || amt <= 0) return toast.error("Enter a valid amount");
    if (amt > due + 0.001) return toast.error(`More than the balance due (${money(due)})`);
    if (!paidOn) return toast.error("Choose the payment date");
    if (!isCreditSale(sale)) return toast.error("This bill is not a credit bill");

    setBusy(true);
    try {
      const paidAt = dayToIso(paidOn);
      const paid = Math.round((alreadyPaid + amt) * 100) / 100;
      const st: "paid" | "partial" = paid >= Number(sale.total) - 0.001 ? "paid" : "partial";
      const patch = { amount_paid: paid, payment_status: st, paid_at: paidAt };

      let result: Awaited<ReturnType<typeof updateOneOrQueue<CreditBill>>> = { ok: false, queued: false, error: "Payment was not saved" };
      let savedByRpc = false;
      let rpcUnavailable = false;
      if (navigator.onLine) {
        const { data, error } = await supabase.rpc("record_sale_payment" as any, {
          p_sale_id: sale.id,
          p_amount: amt,
          p_method: method,
          p_note: note.trim() || null,
          p_paid_at: paidAt,
        } as any);
        if (!error && data) {
          result = { ok: true, queued: false, row: data as CreditBill };
          savedByRpc = true;
        } else if (error) {
          result = { ok: false, queued: false, error: error.message };
          rpcUnavailable = /function .*record_sale_payment|schema cache|does not exist|not found|42883/i.test(error.message);
        }
      }
      // Fallback only when offline or the RPC migration is not applied yet.
      if (!result.ok && !result.queued && (!navigator.onLine || rpcUnavailable)) result = await updateOneOrQueue<CreditBill>("sales", sale.id, patch);
      if (!result.ok && !result.queued) {
        toast.error(result.error ?? "Payment could not be saved. Please try again.");
        return;
      }
      // The server silently drops columns it does not have. If the saved row
      // came back without the credit columns, the migration has not been applied.
      if (result.ok && result.row) {
        const row = result.row as any;
        if (row.amount_paid == null || Math.abs(Number(row.amount_paid) - paid) > 0.005) {
          toast.error("The database has no credit-payment columns yet — run supabase/migrations/20261221090000_pos_credit_sales.sql in Supabase SQL Editor first");
          return;
        }
      }

      // Book the collected money as income on the day it was received.
      const income = {
        id: crypto.randomUUID(),
        kind: "income",
        description: `Credit bill ${billNo(sale.id, sale.created_at)} — ${sale.customer_name || "Customer"}`,
        amount: amt,
        payment_method: method,
        entry_date: paidOn,
        category: "Credit collection",
        vendor: sale.customer_name || null,
        notes: note.trim() || null,
        customer_id: sale.customer_id ?? null,
        customer_name: sale.customer_name ?? null,
        created_by: user?.id ?? null,
      };
      const onlineIncome = await writeOrQueue({ kind: "insert", table: "expenses", payload: income });

      // History line: the RPC writes it atomically; the fallback writes it here.
      if (!savedByRpc) {
        const audit = { id: crypto.randomUUID(), sale_id: sale.id, amount: amt, method, paid_at: paidAt, note: note.trim() || null, created_by: user?.id ?? null };
        if (result.queued) await writeOrQueue({ kind: "insert", table: "sale_payments", payload: audit });
        else {
          const { error } = await supabase.from("sale_payments" as any).insert(audit);
          if (error && !/schema cache|does not exist|not found/i.test(error.message)) {
            toast.warning(`Payment saved, but its history line could not be stored: ${error.message}`);
          }
        }
      }

      const updated = { ...sale, ...(result.row ?? patch), payment_method: "credit" } as CreditBill;
      if (result.queued || !onlineIncome) {
        toast.warning("Payment saved — it will sync when the internet returns", { duration: 6000 });
      } else {
        toast.success(st === "paid" ? "Payment recorded — bill is fully paid" : `Part payment recorded · ${money(Number(sale.total) - paid)} due`);
      }
      onPaid(updated);
      onOpenChange(false);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={!!sale} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <DialogTitle>Collect credit payment</DialogTitle>
          <DialogDescription>
            {sale.customer_name || "Customer"} · bill {money(Number(sale.total))}
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <div className="rounded-lg bg-muted/60 p-3 text-sm space-y-1">
            <div className="flex justify-between"><span className="text-muted-foreground">Bill total</span><span className="tabular-nums">{money(Number(sale.total))}</span></div>
            <div className="flex justify-between"><span className="text-muted-foreground">Paid so far</span><span className="tabular-nums">{money(alreadyPaid)}</span></div>
            <div className="flex justify-between font-semibold"><span>Balance due</span><span className="tabular-nums">{money(due)}</span></div>
          </div>
          <div>
            <Label>Amount received now (₹)</Label>
            <Input type="number" step="0.01" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} />
          </div>
          <div>
            <Label>Payment date</Label>
            <Input type="date" value={paidOn} onChange={(e) => setPaidOn(e.target.value)} />
            <p className="text-[11px] text-muted-foreground mt-1">The money books in the ledger on this day — it defaults to today.</p>
          </div>
          <div>
            <Label>Received by</Label>
            <Select value={method} onValueChange={setMethod}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="cash">Cash</SelectItem>
                <SelectItem value="card">Card</SelectItem>
                <SelectItem value="upi">UPI</SelectItem>
                <SelectItem value="bank">Bank transfer</SelectItem>
                <SelectItem value="other">Other</SelectItem>
              </SelectContent>
            </Select>
            {isBankMethod(method) && <p className="text-[11px] text-muted-foreground mt-1">Goes to the bank balance, not the cash drawer.</p>}
          </div>
          <div>
            <Label>Note (optional)</Label>
            <Input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Optional" />
          </div>
        </div>
        <DialogFooter className="gap-2">
          <Button variant="outline" className="sm:w-auto w-full" onClick={() => onOpenChange(false)} disabled={busy}>Cancel</Button>
          <Button className="sm:w-auto w-full" onClick={confirm} disabled={busy}>{busy ? "Saving…" : "Record payment"}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
