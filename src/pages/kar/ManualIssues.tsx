import { useMemo, useState } from "react";
import { toast } from "sonner";
import { useStore } from "@/lib/kar/store";
import { fmtDate, monthOf, todayISO } from "@/lib/kar/dates";
import { num, fmtChem, downloadCsv } from "@/lib/kar/db";
import { useExportKey, useNewKey } from "@/lib/kar/shortcuts";
import { appConfirm } from "@/components/confirm-provider";
import { Btn, Card, Empty, Field, PageHead, PrintButton, RegTable, YDate, YInput, YSelect, useMonth } from "@/components/kar/ui";
import type { Chemical, ManualIssue } from "@/lib/kar/types";
import { Download, Pencil, Plus, Trash2 } from "lucide-react";

const REASONS = ["Spills", "Returns", "Samples", "Corrections"];
type FormState = { date: string; chemical_id: string; qty_kg: string; reason: string };
const blank = (): FormState => ({ date: todayISO(), chemical_id: "", qty_kg: "", reason: "" });

export default function ManualIssues() {
  const { rows, upsert, remove } = useStore();
  const chemicals = useMemo(() => ([...(rows.chemicals ?? [])] as Chemical[]).sort((a, b) => a.name.localeCompare(b.name)), [rows.chemicals]);
  const issues = (rows.manual_issues ?? []) as ManualIssue[];
  const [month, setMonth] = useMonth();
  const [form, setForm] = useState<FormState>(blank);
  const [editingId, setEditingId] = useState<string | null>(null);

  const set = (p: Partial<FormState>) => setForm((f) => ({ ...f, ...p }));
  const reset = () => { setEditingId(null); setForm(blank()); };
  const newIssue = () => {
    reset();
    setTimeout(() => document.getElementById("issue-chemical")?.focus(), 0);
  };

  const save = async () => {
    if (!form.date) return toast.error("Enter the date.");
    if (!form.chemical_id) return toast.error("Select the chemical.");
    if (!(num(form.qty_kg) > 0)) return toast.error("Quantity must be more than 0.");
    if (!form.reason) return toast.error("Select the reason.");
    await upsert("manual_issues", { id: editingId ?? undefined, date: form.date, chemical_id: form.chemical_id, qty_kg: num(form.qty_kg), reason: form.reason });
    toast.success(editingId ? "Manual issue updated" : "Manual issue saved");
    reset();
  };

  const startEdit = (m: ManualIssue) => {
    setEditingId(m.id);
    setForm({ date: m.date ?? "", chemical_id: m.chemical_id ?? "", qty_kg: String(m.qty_kg ?? ""), reason: m.reason ?? "" });
  };

  const del = async (m: ManualIssue) => {
    if (!(await appConfirm({ title: `Delete manual issue of ${m.chemical_id} (${fmtDate(m.date)})?`, destructive: true, confirmText: "Delete" }))) return;
    await remove("manual_issues", m.id);
    if (editingId === m.id) reset();
  };

  const monthRows = useMemo(
    () => issues.filter((m) => monthOf(m.date) === month).sort((a, b) => (a.date || "").localeCompare(b.date || "")),
    [issues, month],
  );
  const total = monthRows.reduce((a, m) => a + num(m.qty_kg), 0);
  const exportCsv = () => downloadCsv(`manual-issues-${month}`, monthRows.map((m) => ({ date: fmtDate(m.date), chemical: m.chemical_id, qty_kg: m.qty_kg, reason: m.reason })));
  useNewKey(newIssue);
  useExportKey(exportCsv);

  return (
    <div>
      <PageHead title="Manual Issues" sub="Chemicals used outside a batch: spills, returns to supplier, samples and corrections. They reduce stock in the ledger and FIFO register on their date. N = new issue · E = CSV." month={month} onMonth={setMonth}>
        <PrintButton />
        <Btn variant="outline" onClick={exportCsv}><Download size={15} /> CSV</Btn>
      </PageHead>

      <Card title={editingId ? "Edit manual issue" : "New manual issue"} className="mb-4 no-print">
        <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
          <Field label="Date"><YDate type="date" value={form.date} onChange={(e) => set({ date: e.target.value })} /></Field>
          <Field label="Chemical" className="md:col-span-2">
            <YSelect id="issue-chemical" value={form.chemical_id} onChange={(e) => set({ chemical_id: e.target.value })} placeholder="Select chemical" options={chemicals.map((c) => ({ value: c.id, label: c.name }))} />
          </Field>
          <Field label="Qty (kg)"><YInput type="number" inputMode="decimal" step="0.01" value={form.qty_kg} onChange={(e) => set({ qty_kg: e.target.value })} /></Field>
          <Field label="Reason">
            <YSelect value={form.reason} onChange={(e) => set({ reason: e.target.value })} placeholder="Select reason" options={REASONS.map((r) => ({ value: r, label: r }))} />
          </Field>
        </div>
        <div className="mt-3 flex gap-2">
          <Btn onClick={save}><Plus size={15} /> {editingId ? "Update" : "Save issue"}</Btn>
          {editingId && <Btn variant="outline" onClick={reset}>Cancel</Btn>}
        </div>
      </Card>

      <Card title={`Manual issues — ${month} (${monthRows.length})`} className="print-area">
        <div className="hidden print:block mb-2 font-bold">K.A.R. Leathers (P) Ltd., Dindigul — Manual Issues — {month}</div>
        {monthRows.length === 0 ? (
          <Empty>No manual issues in this month.</Empty>
        ) : (
          <RegTable>
            <thead>
              <tr><th>Date</th><th>Chemical</th><th className="text-right">Qty kg</th><th>Reason</th><th className="no-print">Actions</th></tr>
            </thead>
            <tbody>
              {monthRows.map((m) => (
                <tr key={m.id}>
                  <td>{fmtDate(m.date)}</td>
                  <td className="font-medium">{m.chemical_id}</td>
                  <td className="text-right tabular-nums">{fmtChem(m.qty_kg)}</td>
                  <td>{m.reason}</td>
                  <td className="no-print whitespace-nowrap">
                    <button type="button" onClick={() => startEdit(m)} className="p-1 rounded hover:bg-slate-100" title="Edit"><Pencil size={14} /></button>
                    <button type="button" onClick={() => del(m)} className="p-1 rounded hover:bg-red-50 text-red-700" title="Delete"><Trash2 size={14} /></button>
                  </td>
                </tr>
              ))}
              <tr className="bg-slate-50 font-bold"><td colSpan={2}>Total</td><td className="text-right tabular-nums">{fmtChem(total)}</td><td colSpan={2}></td></tr>
            </tbody>
          </RegTable>
        )}
      </Card>
    </div>
  );
}
