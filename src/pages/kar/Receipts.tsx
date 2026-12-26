import { useMemo, useState } from "react";
import { toast } from "sonner";
import { useStore } from "@/lib/kar/store";
import { suppliersForChemical } from "@/lib/kar/derive";
import { bagsFor, round2, suggestSupplierCode } from "@/lib/kar/codes";
import { useExportKey, useNewKey } from "@/lib/kar/shortcuts";
import { fmtDate, monthOf, todayISO } from "@/lib/kar/dates";
import { num, fmtNum, fmtChem, downloadCsv } from "@/lib/kar/db";
import { appConfirm, appPrompt } from "@/components/confirm-provider";
import { Badge, Btn, Card, Empty, Field, PageHead, PrintButton, RegTable, YDate, YInput, YSelect, YText, Calc, useMonth } from "@/components/kar/ui";
import type { Chemical, Receipt, Supplier } from "@/lib/kar/types";
import { Download, Pencil, Plus, Trash2 } from "lucide-react";

type FormState = { date: string; chemical_id: string; bill_no: string; supplier_code: string; rate_per_kg: string; qty_kg: string; remarks: string; chemical_batch_no: string; kg_per_bag: string };
const blank = (): FormState => ({ date: todayISO(), chemical_id: "", bill_no: "", supplier_code: "", rate_per_kg: "", qty_kg: "", remarks: "", chemical_batch_no: "", kg_per_bag: "" });

export default function Receipts() {
  const { rows, upsert, remove } = useStore();
  const chemicals = useMemo(() => ([...(rows.chemicals ?? [])] as Chemical[]).sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0) || a.name.localeCompare(b.name)), [rows.chemicals]);
  const suppliers = (rows.suppliers ?? []) as Supplier[];
  const receipts = (rows.receipts ?? []) as Receipt[];
  const [month, setMonth] = useMonth();
  const [form, setForm] = useState<FormState>(blank);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const set = (patch: Partial<FormState>) => setForm((f) => ({ ...f, ...patch }));
  const chemName = (id: string) => chemicals.find((c) => c.id === id)?.name ?? id;
  const rated = num(form.rate_per_kg), qty = num(form.qty_kg), kpb = num(form.kg_per_bag);
  const amount = Math.round(rated * qty * 100) / 100;
  const bags = bagsFor(qty, kpb);
  const selectedSupplier = suppliers.find((s) => s.code === form.supplier_code);
  const suggested = form.chemical_id ? suppliersForChemical(rows, form.chemical_id) : [];
  const suggestedCodes = new Set(suggested.map((s) => s.code));
  const mappedToChemical = suppliers.filter((s) => s.chemical_id === form.chemical_id).sort((a, b) => a.code.localeCompare(b.code));
  const otherSuppliers = suppliers.filter((s) => s.chemical_id !== form.chemical_id).sort((a, b) => a.code.localeCompare(b.code));
  const supplierOptions = [
    ...mappedToChemical.map((s) => ({ value: s.code, label: `${s.code} — ${s.name}` })),
    ...otherSuppliers.map((s) => ({ value: s.code, label: `${s.code} — ${s.name} (${s.chemical_id})` })),
  ];

  const warnings: string[] = [];
  if (form.supplier_code && form.chemical_id && selectedSupplier && selectedSupplier.chemical_id !== form.chemical_id) {
    warnings.push(`Pair not in master — ${selectedSupplier.code} is registered for ${selectedSupplier.chemical_id}, not ${chemName(form.chemical_id)}. Supplier is not mapped to this chemical.`);
  }
  if (form.supplier_code && !selectedSupplier) warnings.push("Pair not in master — add this supplier + chemical in Tanners Masters → Chemical Suppliers.");
  if (selectedSupplier && form.chemical_id && selectedSupplier.chemical_id === form.chemical_id && !suggestedCodes.has(selectedSupplier.code)) {
    warnings.push("This supplier is not among the usual suppliers for this chemical in Supplier Map.");
  }
  if (qty > 0 && kpb > 0 && Math.abs(qty / kpb - Math.round(qty / kpb)) > 1e-6) {
    warnings.push(`Bag check: ${fmtChem(qty)} kg is ${fmtChem(qty / kpb)} bags at ${fmtChem(kpb)} kg/bag — ${bags} bag(s) by qty. Check kg per bag or quantity.`);
  }
  if (qty > 0 && !kpb) warnings.push("Enter kg per bag so the bag count can be worked out.");
  if (qty > 0 && !form.chemical_batch_no.trim()) warnings.push("Type the chemical batch no. as on the bags (for example 85,86,87/18-26).");

  const reset = () => { setEditingId(null); setForm(blank()); };
  const newReceipt = () => {
    reset();
    window.scrollTo({ top: 0, behavior: "smooth" });
    setTimeout(() => document.getElementById("receipt-chemical")?.focus(), 0);
  };

  const onChemicalChange = (chemical_id: string) => {
    const usual = suppliersForChemical(rows, chemical_id);
    const current = suppliers.find((s) => s.code === form.supplier_code);
    let supplier_code = form.supplier_code;
    if (!current || current.chemical_id !== chemical_id) supplier_code = usual.length === 1 ? usual[0].code : "";
    set({ chemical_id, supplier_code });
  };

  const addSupplier = async () => {
    if (!form.chemical_id) return toast.error("Pick the chemical first.");
    const name = await appPrompt("New supplier name for " + chemName(form.chemical_id), { input: { placeholder: "e.g. Gafoor Traders" }, confirmText: "Add supplier" });
    if (!name || !name.trim()) return;
    const code = suggestSupplierCode(name, form.chemical_id, suppliers);
    await upsert("suppliers", { id: code, code, name: name.trim(), chemical_id: form.chemical_id });
    set({ supplier_code: code });
    toast.success(`Supplier added as ${code}. Map it in Supplier Map if it is a usual supplier.`);
  };

  const startEdit = (r: Receipt) => {
    setEditingId(r.id);
    setForm({
      date: r.date ?? "", chemical_id: r.chemical_id ?? "", bill_no: r.bill_no ?? "", supplier_code: r.supplier_code ?? "",
      rate_per_kg: String(r.rate_per_kg ?? ""), qty_kg: String(r.qty_kg ?? ""), remarks: r.remarks ?? "", chemical_batch_no: r.chemical_batch_no ?? "", kg_per_bag: String(r.kg_per_bag ?? ""),
    });
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const save = async () => {
    if (!form.date) return toast.error("Enter the receipt date.");
    if (!form.chemical_id) return toast.error("Select the chemical.");
    if (!(qty > 0)) return toast.error("Quantity (kg) must be more than 0.");
    if (rated < 0) return toast.error("Rate cannot be negative.");
    setBusy(true);
    try {
      await upsert("receipts", {
        id: editingId ?? undefined,
        date: form.date,
        chemical_id: form.chemical_id,
        bill_no: form.bill_no.trim(),
        supplier_code: form.supplier_code || "",
        supplier_name: selectedSupplier?.name ?? "",
        rate_per_kg: rated,
        qty_kg: qty,
        remarks: form.remarks.trim(),
        chemical_batch_no: form.chemical_batch_no.trim(),
        kg_per_bag: kpb > 0 ? kpb : null,
      });
      toast.success(editingId ? "Receipt updated" : "Receipt saved");
      reset();
    } finally {
      setBusy(false);
    }
  };

  const del = async (r: Receipt) => {
    if (!(await appConfirm({ title: `Delete receipt ${r.bill_no || r.chemical_id} (${fmtDate(r.date)})?`, description: "FIFO stock batches and the ledger will be recalculated.", destructive: true, confirmText: "Delete" }))) return;
    await remove("receipts", r.id);
    if (editingId === r.id) reset();
  };

  const monthRows = useMemo(
    () => receipts.filter((r) => monthOf(r.date) === month).sort((a, b) => (a.date || "").localeCompare(b.date || "") || String(a.created_at ?? "").localeCompare(String(b.created_at ?? ""))),
    [receipts, month],
  );
  const totals = monthRows.reduce((a, r) => ({ qty: a.qty + num(r.qty_kg), amount: a.amount + num(r.qty_kg) * num(r.rate_per_kg) }), { qty: 0, amount: 0 });

  const exportCsv = () =>
    downloadCsv(
      `chemical-receipts-${month}`,
      monthRows.map((r) => ({
        date: fmtDate(r.date), chemical: r.chemical_id, bill_no: r.bill_no, supplier_code: r.supplier_code, supplier_name: r.supplier_name,
        rate_per_kg: r.rate_per_kg, qty_kg: r.qty_kg, amount: round2(num(r.qty_kg) * num(r.rate_per_kg)), bags: bagsFor(num(r.qty_kg), r.kg_per_bag),
        kg_per_bag: r.kg_per_bag ?? "", chemical_batch_no: r.chemical_batch_no, remarks: r.remarks ?? "",
      })),
    );
  useNewKey(newReceipt);
  useExportKey(exportCsv);

  return (
    <div>
      <PageHead title="Chemical Receipts" sub="One row per delivery. Amount, bag count, supplier code and usual-supplier suggestions fill in automatically. Type the chemical batch no. exactly as it is on the bags. Dates are shown dd-mm-yyyy and saved yyyy-mm-dd. N = new receipt · E = CSV." month={month} onMonth={setMonth}>
        <PrintButton />
        <Btn variant="outline" onClick={exportCsv}><Download size={15} /> CSV</Btn>
      </PageHead>

      <Card title={editingId ? "Edit receipt" : "New receipt"} className="mb-4 no-print" sub="Yellow = type / pick. Grey = automatic.">
        <div className="grid grid-cols-2 md:grid-cols-6 gap-3">
          <Field label="Receipt date"><YDate type="date" value={form.date} onChange={(e) => set({ date: e.target.value })} /></Field>
          <Field label="Chemical" className="md:col-span-2">
            <YSelect id="receipt-chemical" value={form.chemical_id} onChange={(e) => onChemicalChange(e.target.value)} placeholder="Select chemical" options={chemicals.map((c) => ({ value: c.id, label: c.name }))} />
          </Field>
          <Field label="Bill no."><YInput value={form.bill_no} onChange={(e) => set({ bill_no: e.target.value })} placeholder="Bill / invoice no." /></Field>
          <Field label="Chemical batch no. (as on bags)" className="md:col-span-2">
            <YInput value={form.chemical_batch_no} onChange={(e) => set({ chemical_batch_no: e.target.value })} placeholder="e.g. 85,86,87/18-26" />
          </Field>
          <Field label="Supplier" className="md:col-span-2">
            <YSelect value={form.supplier_code} onChange={(e) => set({ supplier_code: e.target.value })} placeholder="Select supplier" options={supplierOptions} />
          </Field>
          <Field label="Rate / kg (Rs)"><YInput type="number" inputMode="decimal" step="0.01" value={form.rate_per_kg} onChange={(e) => set({ rate_per_kg: e.target.value })} /></Field>
          <Field label="Qty (kg)"><YInput type="number" inputMode="decimal" step="0.01" value={form.qty_kg} onChange={(e) => set({ qty_kg: e.target.value })} /></Field>
          <Field label="Kg per bag"><YInput type="number" inputMode="decimal" step="0.01" value={form.kg_per_bag} onChange={(e) => set({ kg_per_bag: e.target.value })} /></Field>
          <Field label="Remarks"><YInput value={form.remarks} onChange={(e) => set({ remarks: e.target.value })} placeholder="Optional" /></Field>
          <div className="md:col-span-6 grid grid-cols-2 md:grid-cols-4 gap-2 text-xs">
            <div className="rounded bg-slate-100 border border-slate-300 px-2 py-1.5">Amount: <b>Rs {fmtNum(amount, 2)}</b></div>
            <div className="rounded bg-slate-100 border border-slate-300 px-2 py-1.5">Bags (by qty): <b>{bags}</b></div>
            <div className="rounded bg-slate-100 border border-slate-300 px-2 py-1.5">Supplier code: <b>{form.supplier_code || "—"}</b></div>
            <div className="rounded bg-slate-100 border border-slate-300 px-2 py-1.5">
              Usual supplier(s): <b>{suggested.length ? suggested.map((s) => `${s.name} (${s.code})`).join(", ") : "None mapped"}</b>
            </div>
          </div>
        </div>
        {warnings.length > 0 && (
          <div className="mt-2 rounded border border-amber-400 bg-amber-50 text-amber-900 text-xs px-3 py-2 space-y-1">
            {warnings.map((w, i) => <div key={i}><Badge tone="amber">Check</Badge> {w}</div>)}
          </div>
        )}
        <div className="mt-3 flex flex-wrap gap-2">
          <Btn onClick={save} disabled={busy}><Plus size={15} /> {editingId ? "Update receipt" : "Save receipt"}</Btn>
          <Btn variant="outline" onClick={addSupplier}>+ New supplier for this chemical</Btn>
          {editingId && <Btn variant="outline" onClick={reset}>Cancel</Btn>}
        </div>
      </Card>

      <Card title={`Receipts — ${month} (${monthRows.length})`} className="print-area">
        <div className="hidden print:block mb-2 font-bold">K.A.R. Leathers (P) Ltd., Dindigul — Chemical Receipts — {month}</div>
        {monthRows.length === 0 ? (
          <Empty>No chemical receipts in this month.</Empty>
        ) : (
          <RegTable>
            <thead>
              <tr>
                <th>Date</th><th>Chemical</th><th>Bill no.</th><th>Supplier</th><th>Code</th><th className="text-right">Rate/kg</th>
                <th className="text-right">Qty kg</th><th className="text-right">Amount Rs</th><th className="text-right">Kg/bag</th><th className="text-right">Bags</th>
                <th>Chemical batch no.</th><th>Remarks</th><th className="no-print">Actions</th>
              </tr>
            </thead>
            <tbody>
              {monthRows.map((r) => (
                <tr key={r.id}>
                  <td className="whitespace-nowrap">{fmtDate(r.date)}</td>
                  <td className="font-medium">{r.chemical_id}</td>
                  <td>{r.bill_no}</td>
                  <td>{r.supplier_name}</td>
                  <td>{r.supplier_code}</td>
                  <td className="text-right tabular-nums">{fmtNum(r.rate_per_kg, 2)}</td>
                  <td className="text-right tabular-nums">{fmtChem(r.qty_kg)}</td>
                  <td className="text-right tabular-nums bg-slate-50">{fmtNum(num(r.qty_kg) * num(r.rate_per_kg), 2)}</td>
                  <td className="text-right tabular-nums">{r.kg_per_bag ? fmtChem(r.kg_per_bag) : ""}</td>
                  <td className="text-right tabular-nums bg-slate-50">{bagsFor(num(r.qty_kg), r.kg_per_bag) || ""}</td>
                  <td className="font-mono text-[11px]">{r.chemical_batch_no}</td>
                  <td>{r.remarks}</td>
                  <td className="no-print whitespace-nowrap">
                    <button type="button" onClick={() => startEdit(r)} className="p-1 rounded hover:bg-slate-100" title="Edit"><Pencil size={14} /></button>
                    <button type="button" onClick={() => del(r)} className="p-1 rounded hover:bg-red-50 text-red-700" title="Delete"><Trash2 size={14} /></button>
                  </td>
                </tr>
              ))}
              <tr className="bg-slate-50 font-bold">
                <td colSpan={6}>Total for {month}</td>
                <td className="text-right tabular-nums">{fmtChem(totals.qty)}</td>
                <td className="text-right tabular-nums">{fmtNum(totals.amount, 2)}</td>
                <td colSpan={5}></td>
              </tr>
            </tbody>
          </RegTable>
        )}
      </Card>
    </div>
  );
}
