import { useEffect, useMemo, useState } from "react";
import { Download, Link2, Search, Settings2, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { appConfirm, appPrompt } from "@/components/confirm-provider";
import { writeOrQueue } from "@/lib/offline/sync";
import { dayLabel, isBankMethod, localDay, money, today } from "@/lib/format";
import { billNo } from "@/lib/print/tickets";
import {
  candidateMatches, loadMatchRules, parseStatement, ruleFor, saveMatchRules,
  type BankTx, type MatchRule, type RecordedUpi,
} from "@/lib/upi-reconcile";

type Entry = {
  id: string;
  kind: "expense" | "purchase" | "income";
  description: string;
  amount: number;
  payment_method: string;
  entry_date: string;
  category: string | null;
  vendor: string | null;
  notes: string | null;
  created_by?: string | null;
};
type Sale = { id: string; total: number; payment_method: string; created_at: string; customer_name: string | null };
type Token = { id: string; day: string; token_no: string; service: string | null; amount: number; payment_method?: string | null; customer_name: string | null };
type State = "matched" | "near" | "unmatched" | "ignored" | "recorded";
type Row = { tx: BankTx; state: State; matchId: string | null; isDebit?: boolean };
type Batch = { id: string; name: string; statement_date: string; status: string; credit_total: number; matched_count: number; unmatched_count: number };

export function ReconcileDialog({
  open, onOpenChange, sales, tokens, entries, onAddEntry, userId,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  sales: Sale[];
  tokens: Token[];
  entries: Entry[];
  onAddEntry: (entry: Entry) => void;
  userId?: string;
}) {
  const [raw, setRaw] = useState("");
  const [rows, setRows] = useState<Row[]>([]);
  const [rules, setRules] = useState<MatchRule[]>([]);
  const [showRules, setShowRules] = useState(false);
  const [filter, setFilter] = useState<"all" | State>("all");
  const [query, setQuery] = useState("");
  const [tolerance, setTolerance] = useState("10");
  const [dateWindow, setDateWindow] = useState("4");
  const [defaultMethod, setDefaultMethod] = useState<"upi" | "bank">("upi");
  const [autoPostUnmatched, setAutoPostUnmatched] = useState(true);
  const [batchId, setBatchId] = useState<string | null>(null);
  const [batches, setBatches] = useState<Batch[]>([]);

  useEffect(() => {
    if (!open) return;
    setRules(loadMatchRules());
    setRows([]); setRaw(""); setFilter("all"); setQuery(""); setAutoPostUnmatched(true); setBatchId(null);
    if (navigator.onLine) {
      void supabase.from("bank_reconciliations" as any)
        .select("id,name,statement_date,status,credit_total,matched_count,unmatched_count")
        .order("created_at", { ascending: false }).limit(5)
        .then(({ data }) => setBatches((data ?? []) as unknown as Batch[]));
    }
  }, [open]);

  const recorded = useMemo<RecordedUpi[]>(() => [
    ...sales.filter((s) => isBankMethod(s.payment_method)).map((s) => ({
      kind: "sale" as const, id: s.id, amount: Number(s.total) || 0,
      date: localDay(s.created_at), method: s.payment_method,
      label: `${s.customer_name || "Walk-in"}${billNo(s.id, s.created_at) ? ` · ${billNo(s.id, s.created_at)}` : ""}`,
    })),
    ...tokens.filter((t) => isBankMethod(t.payment_method ?? "upi")).map((t) => ({
      kind: "token" as const, id: t.id, amount: Number(t.amount) || 0,
      date: t.day, method: t.payment_method ?? "upi", label: `Token ${t.token_no} · ${t.customer_name || "Walk-in"}`,
    })),
    ...entries.filter((e) => e.kind === "income" && isBankMethod(e.payment_method)).map((e) => ({
      kind: "income" as const, id: e.id, amount: Number(e.amount) || 0,
      date: e.entry_date, method: e.payment_method, label: e.description,
    })),
  ], [sales, tokens, entries]);

  const makeEntry = (tx: BankTx, kind: "income" | "expense", method: string, category: string, description?: string): Entry => ({
    id: crypto.randomUUID(), kind, description: description || tx.description,
    amount: Math.abs(tx.amount), payment_method: method, entry_date: tx.date,
    category, vendor: null, notes: tx.ref ? `Ref ${tx.ref}` : null, created_by: userId ?? null,
  });

  const persistItem = (id: string, status: State, match?: RecordedUpi | null, row?: Row) => {
    if (!batchId) return;
    void supabase.from("bank_reconciliation_items" as any).update({
      status, matched_kind: match?.kind ?? null, matched_id: match?.id ?? null,
      difference: match && row ? Number((match.amount - row.tx.amount).toFixed(2)) : 0,
      updated_at: new Date().toISOString(),
    } as any).eq("id", id);
  };

  const parse = async () => {
    if (!navigator.onLine) return toast.error("Connect to the internet so this reconciliation review can be saved");
    const transactions = parseStatement(raw, true);
    if (!transactions.length) return toast.error("Nothing recognised — paste rows containing a date and an amount");

    const used = new Set<string>();
    const tol = Math.max(0, Number(tolerance) || 0);
    const days = Math.max(0, Number(dateWindow) || 0);
    let next: Row[] = transactions.map((tx) => {
      if (tx.amount < 0) return { tx, state: "ignored", matchId: null, isDebit: true };
      const rule = ruleFor(tx, rules);
      if (rule?.action === "ignore") return { tx, state: "ignored", matchId: null };
      if (rule?.action === "income") return { tx, state: "recorded", matchId: null };
      const available = recorded.filter((r) => !used.has(r.id));
      const exact = candidateMatches(tx, available, 0, days)[0];
      if (exact) { used.add(exact.id); return { tx, state: "matched", matchId: exact.id }; }
      const near = candidateMatches(tx, available, tol, days)[0];
      if (near) { used.add(near.id); return { tx, state: "near", matchId: near.id }; }
      return { tx, state: "unmatched", matchId: null };
    });

    for (const row of next) {
      if (row.state !== "recorded") continue;
      const rule = ruleFor(row.tx, rules);
      const entry = makeEntry(row.tx, "income", defaultMethod, rule?.category || "UPI / bank credit");
      await writeOrQueue({ kind: "insert", table: "expenses", payload: entry });
      onAddEntry(entry);
    }
    if (autoPostUnmatched) {
      const unmatched = next.filter((r) => r.state === "unmatched");
      for (const row of unmatched) {
        const entry = makeEntry(row.tx, "income", defaultMethod, "UPI / bank credit");
        await writeOrQueue({ kind: "insert", table: "expenses", payload: entry });
        onAddEntry(entry);
      }
      if (unmatched.length) {
        const recordedIds = new Set(unmatched.map((r) => r.tx.id));
        next = next.map((r) => recordedIds.has(r.tx.id) ? { ...r, state: "recorded" } : r);
        toast.success(`${unmatched.length} unmatched credit${unmatched.length === 1 ? "" : "s"} posted as ${defaultMethod.toUpperCase()} income`);
      }
    }
    setRows(next);

    const credits = next.filter((r) => r.tx.amount > 0);
    const creditTotal = credits.reduce((sum, r) => sum + r.tx.amount, 0);
    const debitTotal = next.filter((r) => r.tx.amount < 0).reduce((sum, r) => sum + Math.abs(r.tx.amount), 0);
    const statementDate = transactions.map((t) => t.date).sort().at(-1) || today();
    const id = crypto.randomUUID();
    const matchedCount = next.filter((r) => r.state === "matched").length;
    const unmatchedCount = next.filter((r) => r.state === "unmatched" || r.state === "near").length;
    const { data: batch } = await supabase.from("bank_reconciliations" as any).insert({
      id, name: `UPI / bank · ${dayLabel(statementDate)}`, statement_date: statementDate,
      status: "review", credit_total: creditTotal, debit_total: debitTotal,
      matched_count: matchedCount, unmatched_count: unmatchedCount, created_by: userId ?? null,
    } as any).select("id").maybeSingle();
    const savedBatch = batch as unknown as { id: string } | null;
    if (savedBatch) {
      setBatchId(savedBatch.id);
      const items = next.map((row) => {
        const match = row.matchId ? recorded.find((r) => r.id === row.matchId) : null;
        return {
          id: row.tx.id, batch_id: savedBatch.id, transaction_date: row.tx.date,
          description: row.tx.description, reference: row.tx.ref ?? null, amount: row.tx.amount,
          status: row.isDebit ? "ignored" : row.state, matched_kind: match?.kind ?? null,
          matched_id: match?.id ?? null, difference: match ? Number((match.amount - row.tx.amount).toFixed(2)) : 0,
        };
      });
      void supabase.from("bank_reconciliation_items" as any).insert(items as any[]);
      setBatches((xs) => [{ id, name: `UPI / bank · ${dayLabel(statementDate)}`, statement_date: statementDate, status: "review", credit_total: creditTotal, matched_count: matchedCount, unmatched_count: unmatchedCount }, ...xs].slice(0, 5));
    }
    toast.success(`${credits.length} credits and ${next.length - credits.length} debits imported`);
  };

  const counts = Object.fromEntries((["matched", "near", "unmatched", "ignored", "recorded"] as State[]).map((key) => [key, rows.filter((r) => r.state === key).length])) as Record<State, number>;
  const visible = rows.filter((r) => filter === "all" || r.state === filter)
    .filter((r) => !query.trim() || `${r.tx.description} ${r.tx.ref ?? ""}`.toLowerCase().includes(query.trim().toLowerCase()));
  const credits = rows.filter((r) => r.tx.amount > 0);
  const creditTotal = credits.reduce((sum, r) => sum + r.tx.amount, 0);
  const debitTotal = rows.filter((r) => r.tx.amount < 0).reduce((sum, r) => sum + Math.abs(r.tx.amount), 0);

  const markIgnored = (id: string) => {
    const row = rows.find((r) => r.tx.id === id);
    setRows((xs) => xs.map((r) => r.tx.id === id ? { ...r, state: "ignored" } : r));
    persistItem(id, "ignored", null, row);
  };
  const linkMatch = (id: string, matchId: string) => {
    const row = rows.find((r) => r.tx.id === id);
    const match = recorded.find((r) => r.id === matchId) ?? null;
    setRows((xs) => xs.map((r) => r.tx.id === id ? { ...r, state: "matched", matchId } : r));
    persistItem(id, "matched", match, row);
  };
  const saveEntry = async (row: Row, entry: Entry, message: string) => {
    await writeOrQueue({ kind: "insert", table: "expenses", payload: entry });
    onAddEntry(entry);
    setRows((xs) => xs.map((r) => r.tx.id === row.tx.id ? { ...r, state: "recorded" } : r));
    persistItem(row.tx.id, "recorded");
    toast.success(message);
  };
  const recordIncome = (row: Row, method = defaultMethod) => saveEntry(row, makeEntry(row.tx, "income", method, "UPI / bank credit"), `${money(row.tx.amount)} recorded as ${method.toUpperCase()} income`);
  const recordCharge = (row: Row) => saveEntry(row, makeEntry(row.tx, "expense", "bank", "Bank / Fees", `Bank charge — ${row.tx.description}`), `${money(Math.abs(row.tx.amount))} recorded as bank charge`);

  const recordAll = async () => {
    const targets = rows.filter((r) => r.state === "unmatched");
    if (!targets.length) return;
    if (!(await appConfirm({ title: `Record ${targets.length} unmatched credits?`, description: "Each will become an income entry in the ledger.", confirmText: "Record all" }))) return;
    for (const row of targets) await recordIncome(row);
  };
  const addRule = async (row: Row, action: "ignore" | "income") => {
    const result = await appPrompt(action === "ignore" ? "Always ignore similar rows" : "Always record similar rows as income", {
      description: "The keyword is matched anywhere in the bank description.", input: { placeholder: "e.g. salary, refund, partner deposit" },
    });
    const keyword = (result ?? "").trim();
    if (!keyword) return;
    const next = [...rules, { keyword, action, category: action === "income" ? "UPI / bank credit" : undefined }];
    setRules(next); await saveMatchRules(next);
    if (action === "ignore") markIgnored(row.tx.id);
    toast.success(`Rule saved for “${keyword}”`);
  };
  const removeRule = async (keyword: string) => {
    const next = rules.filter((r) => r.keyword !== keyword);
    setRules(next); await saveMatchRules(next);
  };
  const finish = async () => {
    if (!batchId) return;
    if (counts.unmatched || counts.near) return toast.error("Resolve near and unmatched rows before finishing");
    const { error } = await supabase.from("bank_reconciliations" as any).update({ status: "completed", completed_at: new Date().toISOString() } as any).eq("id", batchId);
    if (error) return toast.error(error.message);
    setBatches((xs) => xs.map((b) => b.id === batchId ? { ...b, status: "completed" } : b));
    toast.success("Reconciliation completed and saved");
  };
  const exportReview = () => {
    const data = rows.map((r) => {
      const match = r.matchId ? recorded.find((x) => x.id === r.matchId) : null;
      return [r.tx.date, r.tx.description, r.tx.ref ?? "", r.tx.amount, r.isDebit ? "debit" : r.state, match ? `${match.kind}: ${match.label}` : ""];
    });
    const csv = [["date", "description", "reference", "amount", "result", "matched_to"], ...data]
      .map((row) => row.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(",")).join("\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
    const link = document.createElement("a"); link.href = url; link.download = `upi-reconcile-${today()}.csv`; link.click(); URL.revokeObjectURL(url);
  };
  const paste = async () => {
    try { const text = await navigator.clipboard.readText(); if (text) setRaw((x) => x ? `${x}\n${text}` : text); }
    catch { toast.error("Clipboard unavailable — paste with Ctrl/Cmd-V"); }
  };
  const kindLabel = (kind: RecordedUpi["kind"]) => kind === "sale" ? "Sale" : kind === "token" ? "Token" : "Income";

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2"><Link2 className="w-4 h-4" /> UPI / bank reconciliation</DialogTitle>
          <DialogDescription>Import credits and debits, match each row to the books, record missing income or charges, and save the review for audit.</DialogDescription>
        </DialogHeader>

        {!rows.length ? (
          <div className="space-y-3">
            <Textarea rows={8} value={raw} onChange={(e) => setRaw(e.target.value)} className="font-mono text-xs"
              placeholder={"Date\tDescription\tReference\tAmount\n24-09-2026\tUPI/CR/4321/RAVI\t4321987\t₹1,200\n24-09-2026\tBANK CHARGE\t\t₹12 Dr"} />
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              <div><Label className="text-xs">Amount tolerance ₹</Label><Input type="number" min="0" value={tolerance} onChange={(e) => setTolerance(e.target.value)} /></div>
              <div><Label className="text-xs">Settlement window</Label><Select value={dateWindow} onValueChange={setDateWindow}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent>{[0, 1, 3, 4, 7].map((d) => <SelectItem key={d} value={String(d)}>{d === 0 ? "Same day" : `±${d} days`}</SelectItem>)}</SelectContent></Select></div>
              <div><Label className="text-xs">Auto-record as</Label><Select value={defaultMethod} onValueChange={(v) => setDefaultMethod(v as "upi" | "bank")}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="upi">UPI income</SelectItem><SelectItem value="bank">Bank income</SelectItem></SelectContent></Select></div>
              <div className="flex items-end gap-2"><Button onClick={() => void parse()} disabled={!raw.trim()}>Import & match</Button><Button variant="outline" onClick={() => void paste()}>Paste</Button></div>
            </div>
            <label className="flex items-center gap-2 text-xs text-muted-foreground">
              <input type="checkbox" checked={autoPostUnmatched} onChange={(e) => setAutoPostUnmatched(e.target.checked)} />
              Match sales first, then post unmatched credits as {defaultMethod.toUpperCase()} income
            </label>
            <p className="text-xs text-muted-foreground">Supports CSV, tab-separated bank exports, separate Debit/Credit columns, UTR references and settlement delays. Each book entry can match only once.</p>
            {!!batches.length && <RecentBatches batches={batches} />}
          </div>
        ) : (
          <div className="space-y-3">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              <Summary label="Bank credits" value={money(creditTotal)} />
              <Summary label="Bank debits" value={money(debitTotal)} />
              <Summary label="Matched" value={String(counts.matched)} />
              <Summary label="Needs review" value={String(counts.unmatched + counts.near)} warning />
            </div>
            <div className="flex flex-wrap gap-1.5">
              {(["all", "unmatched", "near", "matched", "recorded", "ignored"] as const).map((key) => (
                <button key={key} onClick={() => setFilter(key)} aria-pressed={filter === key}
                  className={`rounded-full border px-2.5 py-1 text-xs capitalize transition ${filter === key ? "bg-primary text-primary-foreground border-primary" : "hover:bg-accent"}`}>
                  {key}{key !== "all" ? ` ${counts[key]}` : ""}
                </button>
              ))}
            </div>
            <div className="relative"><Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" /><Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search description or reference…" className="pl-9" /></div>
            {!!counts.unmatched && <div className="flex flex-wrap gap-2 rounded-lg bg-muted/50 p-2"><Button size="sm" onClick={() => void recordAll()}>Record all unmatched</Button><Button size="sm" variant="outline" onClick={() => setDefaultMethod("bank")}>Default: bank</Button><Button size="sm" variant="ghost" onClick={() => setRows((xs) => xs.map((r) => r.state === "unmatched" ? { ...r, state: "ignored" } : r))}>Ignore all</Button></div>}

            <div className="divide-y rounded-lg border">
              {visible.map((row) => {
                const match = row.matchId ? recorded.find((r) => r.id === row.matchId) : null;
                const candidates = !row.isDebit && row.state !== "matched" && row.state !== "recorded" ? candidateMatches(row.tx, recorded, Math.max(10, Number(tolerance) || 0), Math.max(7, Number(dateWindow) || 0)) : [];
                return <div key={row.tx.id} className="p-3 space-y-2">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0"><div className="text-sm font-medium truncate">{row.tx.description}</div><div className="text-[11px] text-muted-foreground">{dayLabel(row.tx.date)}{row.tx.ref ? ` · ref ${row.tx.ref}` : ""}</div></div>
                    <div className="text-right shrink-0"><div className={`font-semibold tabular-nums ${row.tx.amount < 0 ? "text-destructive" : "text-success"}`}>{row.tx.amount < 0 ? "−" : "+"} {money(Math.abs(row.tx.amount))}</div><Badge variant="outline" className="mt-1 capitalize">{row.isDebit ? "debit" : row.state}</Badge></div>
                  </div>
                  {match && <p className="text-xs text-muted-foreground">↔ {kindLabel(match.kind)}: {match.label} · {money(match.amount)}{Math.abs(match.amount - row.tx.amount) >= 0.01 ? ` · difference ${money(Math.abs(match.amount - row.tx.amount))}` : ""}</p>}
                  {row.isDebit && Math.abs(row.tx.amount) <= 500 && <div className="flex gap-1.5"><Button size="sm" variant="outline" onClick={() => void recordCharge(row)}>Record bank charge</Button><Button size="sm" variant="ghost" onClick={() => markIgnored(row.tx.id)}>Ignore</Button></div>}
                  {!row.isDebit && !["matched", "recorded", "ignored"].includes(row.state) && <div className="flex flex-wrap gap-1.5">
                    <Button size="sm" variant="outline" onClick={() => void recordIncome(row)}>Record {defaultMethod.toUpperCase()} income</Button>
                    <Button size="sm" variant="ghost" onClick={() => void recordIncome(row, defaultMethod === "upi" ? "bank" : "upi")}>As {defaultMethod === "upi" ? "bank" : "UPI"}</Button>
                    {!!candidates.length && <Select onValueChange={(value) => value && linkMatch(row.tx.id, value)}><SelectTrigger className="h-8 w-52 text-xs"><SelectValue placeholder="Match to book entry…" /></SelectTrigger><SelectContent>{candidates.map((c) => <SelectItem key={c.id} value={c.id}>{kindLabel(c.kind)}: {c.label} · {dayLabel(c.date)}</SelectItem>)}</SelectContent></Select>}
                    <Button size="sm" variant="ghost" onClick={() => markIgnored(row.tx.id)}>Ignore once</Button>
                    <Button size="sm" variant="ghost" onClick={() => void addRule(row, "ignore")}>Always ignore…</Button>
                    <Button size="sm" variant="ghost" onClick={() => void addRule(row, "income")}>Always record…</Button>
                  </div>}
                </div>;
              })}
              {!visible.length && <p className="p-6 text-center text-sm text-muted-foreground">Nothing in this filter.</p>}
            </div>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2">
          <Button variant="ghost" size="sm" onClick={() => setShowRules((v) => !v)}><Settings2 className="w-3.5 h-3.5 mr-1" /> {showRules ? "Hide" : "Show"} auto-rules ({rules.length})</Button>
          <div className="flex gap-2">{!!rows.length && <Button variant="ghost" size="sm" onClick={exportReview}><Download className="w-3.5 h-3.5 mr-1" /> Export</Button>}{!!batchId && <Button size="sm" onClick={() => void finish()} disabled={!!counts.unmatched || !!counts.near}>Finish reconciliation</Button>}</div>
        </div>
        {showRules && <div className="space-y-1.5 rounded-lg border p-3">
          {!rules.length && <p className="text-xs text-muted-foreground">No auto-rules yet.</p>}
          {rules.map((rule) => <div key={rule.keyword} className="flex items-center justify-between gap-2 text-xs"><span className="truncate">“{rule.keyword}” → {rule.action === "ignore" ? "ignore" : `record ${rule.category || "income"}`}</span><Button size="icon" variant="ghost" className="h-6 w-6" onClick={() => void removeRule(rule.keyword)}><Trash2 className="w-3 h-3 text-destructive" /></Button></div>)}
        </div>}
        <DialogFooter><Button variant="ghost" onClick={() => onOpenChange(false)}>Close</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function Summary({ label, value, warning }: { label: string; value: string; warning?: boolean }) {
  return <div className="rounded-lg border bg-card p-2.5"><div className="text-[10px] uppercase tracking-wide text-muted-foreground">{label}</div><div className={`mt-1 font-semibold tabular-nums ${warning ? "text-warning-foreground" : ""}`}>{value}</div></div>;
}

function RecentBatches({ batches }: { batches: Batch[] }) {
  return <div className="rounded-lg border p-3 space-y-2"><div className="text-sm font-semibold">Recent reconciliations</div>{batches.map((b) => <div key={b.id} className="flex items-center justify-between gap-2 text-xs"><span>{b.name}</span><span>{money(b.credit_total)} · {b.matched_count} matched · {b.unmatched_count} open</span><Badge variant="outline">{b.status}</Badge></div>)}</div>;
}
