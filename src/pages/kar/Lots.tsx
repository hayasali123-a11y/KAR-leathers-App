import { useMemo, useState } from "react";
import { toast } from "sonner";
import { useStore, useTable } from "@/lib/kar/store";
import { lotSummary } from "@/lib/kar/recipe";
import { fmtDate, todayISO } from "@/lib/kar/dates";
import { num, downloadCsv } from "@/lib/kar/db";
import { useExportKey, useNewKey } from "@/lib/kar/shortcuts";
import { appConfirm } from "@/components/confirm-provider";
import { Badge, Btn, Card, Empty, Field, PageHead, PrintButton, RegTable, YDate, YInput, YSelect, useMonth } from "@/components/kar/ui";
import type { HideSupplier, Lot, Soaking, Row } from "@/lib/kar/types";
import { Download, Pencil, Plus, Trash2 } from "lucide-react";

type FormState = { lot_no: string; received_date: string; hide_supplier_code: string; invoice_no: string; invoice_date: string; total_pieces: string };

const blank = (): FormState => ({ lot_no: "", received_date: todayISO(), hide_supplier_code: "", invoice_no: "", invoice_date: "", total_pieces: "" });

export default function Lots() {
  const { upsert, remove } = useStore();
  const lots = useTable<Lot>("lots");
  const soakings = useTable<Soaking>("soakings");
  const hideSuppliers = useTable<HideSupplier>("hide_suppliers");
  const [form, setForm] = useState<FormState>(blank);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [busy, setBusy] = useState(false);

  const rows = useMemo(
    () =>
      [...lots]
        .sort((a, b) => (b.received_date || "").localeCompare(a.received_date || "") || String(a.lot_no).localeCompare(String(b.lot_no)))
        .map((lot) => ({ lot, ...lotSummary(lot, soakings) })),
    [lots, soakings],
  );
  const filtered = rows.filter((r) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return [r.lot.lot_no, r.lot.hide_supplier_name, r.lot.hide_supplier_code, r.lot.invoice_no].some((v) => String(v ?? "").toLowerCase().includes(q));
  });

  const set = (patch: Partial<FormState>) => setForm((f) => ({ ...f, ...patch }));

  const startEdit = (lot: Lot) => {
    setEditingId(lot.id);
    setForm({
      lot_no: lot.lot_no ?? "",
      received_date: lot.received_date ?? "",
      hide_supplier_code: lot.hide_supplier_code ?? "",
      invoice_no: lot.invoice_no ?? "",
      invoice_date: lot.invoice_date ?? "",
      total_pieces: String(lot.total_pieces ?? ""),
    });
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const reset = () => {
    setEditingId(null);
    setForm(blank());
  };
  const newLot = () => {
    reset();
    window.scrollTo({ top: 0, behavior: "smooth" });
    setTimeout(() => document.getElementById("lot-no")?.focus(), 0);
  };

  const save = async () => {
    const lotNo = form.lot_no.trim().toUpperCase();
    if (!lotNo) return toast.error("Enter the lot number (for example L61).");
    if (lots.some((l) => l.id !== editingId && (l.lot_no || "").trim().toUpperCase() === lotNo)) return toast.error(`Lot ${lotNo} already exists. Lot numbers are unique.`);
    if (!form.received_date) return toast.error("Enter the received date.");
    const pieces = num(form.total_pieces);
    if (!(pieces > 0)) return toast.error("Total pieces must be more than 0.");
    if (editingId) {
      const existing = lots.find((l) => l.id === editingId);
      const soaked = soakings.filter((s) => s.lot_id === editingId).reduce((a, s) => a + num(s.pieces), 0);
      if (existing && pieces < soaked) return toast.error(`${soaked} pieces are already soaked from this lot. Total pieces cannot be less than that.`);
    }
    const supplier = hideSuppliers.find((h) => h.code === form.hide_supplier_code);
    setBusy(true);
    try {
      await upsert("lots", {
        id: editingId ?? undefined,
        lot_no: lotNo,
        received_date: form.received_date,
        hide_supplier_code: form.hide_supplier_code || "",
        hide_supplier_name: supplier?.name ?? "",
        invoice_no: form.invoice_no.trim(),
        invoice_date: form.invoice_date || "",
        total_pieces: Math.round(pieces),
      });
      toast.success(editingId ? "Lot updated" : `Lot ${lotNo} saved`);
      reset();
    } finally {
      setBusy(false);
    }
  };

  const del = async (lot: Lot) => {
    if (soakings.some((s) => s.lot_id === lot.id)) return toast.error("This lot has soaking entries. Remove them first.");
    if (!(await appConfirm({ title: `Delete lot ${lot.lot_no}?`, description: "This cannot be undone.", destructive: true, confirmText: "Delete" }))) return;
    await remove("lots", lot.id);
    if (editingId === lot.id) reset();
    toast.success("Lot deleted");
  };

  const exportCsv = () => {
    downloadCsv(
      "lot-register",
      filtered.map((r) => ({
        lot_no: r.lot.lot_no,
        received_date: fmtDate(r.lot.received_date),
        hide_supplier_code: r.lot.hide_supplier_code,
        hide_supplier_name: r.lot.hide_supplier_name,
        invoice_no: r.lot.invoice_no,
        invoice_date: fmtDate(r.lot.invoice_date),
        total_pieces: r.lot.total_pieces,
        soaked_to_date: r.soaked_to_date,
        balance_pieces: r.balance_pieces,
        soakings_so_far: r.soakings_so_far,
      })),
    );
  };

  useNewKey(newLot);
  useExportKey(exportCsv);

  return (
    <div>
      <PageHead title="Lot Register" sub="Step 1: enter each lot once when hides arrive. Soaked pieces, balance and the number of soakings fill in automatically. N = new lot · E = CSV.">
        <PrintButton />
        <Btn variant="outline" onClick={exportCsv}><Download size={15} /> CSV</Btn>
      </PageHead>

      <Card title={editingId ? "Edit lot" : "New lot"} className="mb-4 no-print" sub="Yellow = type. Grey = automatic.">
        <div className="grid grid-cols-2 md:grid-cols-6 gap-3">
          <Field label="Lot no.">
            <YInput id="lot-no" value={form.lot_no} onChange={(e) => set({ lot_no: e.target.value.toUpperCase() })} placeholder="L61" />
          </Field>
          <Field label="Received date">
            <YDate type="date" value={form.received_date} onChange={(e) => set({ received_date: e.target.value })} />
          </Field>
          <Field label="Hide supplier" className="md:col-span-2">
            <YSelect
              value={form.hide_supplier_code}
              onChange={(e) => set({ hide_supplier_code: e.target.value })}
              placeholder="Select supplier"
              options={hideSuppliers.map((h) => ({ value: h.code, label: `${h.code} — ${h.name}` }))}
            />
          </Field>
          <Field label="Invoice no.">
            <YInput value={form.invoice_no} onChange={(e) => set({ invoice_no: e.target.value })} placeholder="Invoice / bill no." />
          </Field>
          <Field label="Invoice date">
            <YDate type="date" value={form.invoice_date} onChange={(e) => set({ invoice_date: e.target.value })} />
          </Field>
          <Field label="Total pieces">
            <YInput type="number" inputMode="numeric" min={1} value={form.total_pieces} onChange={(e) => set({ total_pieces: e.target.value })} placeholder="e.g. 500" />
          </Field>
          <div className="md:col-span-4 flex items-end gap-2">
            <Btn onClick={save} disabled={busy}><Plus size={15} /> {editingId ? "Update lot" : "Save lot"}</Btn>
            {editingId && <Btn variant="outline" onClick={reset}>Cancel</Btn>}
          </div>
        </div>
      </Card>

      <Card
        title={`Lots (${filtered.length})`}
        className="print-area"
        right={
          <input className="border border-slate-300 rounded px-2 py-1 text-xs no-print w-48" placeholder="Search lot / supplier / invoice" value={search} onChange={(e) => setSearch(e.target.value)} />
        }
      >
        <div className="hidden print:block mb-2">
          <div className="font-bold">K.A.R. Leathers (P) Ltd., Dindigul — Lot Register</div>
        </div>
        {filtered.length === 0 ? (
          <Empty>No lots yet. Add the first lot above when hides arrive.</Empty>
        ) : (
          <RegTable>
            <thead>
              <tr>
                <th>#</th><th>Lot no.</th><th>Received</th><th>Hide supplier</th><th>Invoice</th><th>Invoice date</th>
                <th className="text-right">Total pcs</th><th className="text-right">Soaked to date</th><th className="text-right">Balance pcs</th><th className="text-right">Soakings</th>
                <th className="no-print">Actions</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((r, i) => (
                <tr key={r.lot.id}>
                  <td>{i + 1}</td>
                  <td className="font-semibold">{r.lot.lot_no}</td>
                  <td>{fmtDate(r.lot.received_date)}</td>
                  <td>{r.lot.hide_supplier_code ? `${r.lot.hide_supplier_code} — ` : ""}{r.lot.hide_supplier_name}</td>
                  <td>{r.lot.invoice_no}</td>
                  <td>{fmtDate(r.lot.invoice_date)}</td>
                  <td className="text-right tabular-nums">{Number(r.lot.total_pieces || 0).toLocaleString("en-IN")}</td>
                  <td className="text-right tabular-nums bg-slate-100">{r.soaked_to_date.toLocaleString("en-IN")}</td>
                  <td className="text-right tabular-nums bg-slate-100">
                    <span className={r.balance_pieces < 0 ? "text-red-700 font-bold" : ""}>{r.balance_pieces.toLocaleString("en-IN")}</span>
                  </td>
                  <td className="text-right tabular-nums bg-slate-100">{r.soakings_so_far}</td>
                  <td className="no-print whitespace-nowrap">
                    <button type="button" onClick={() => startEdit(r.lot)} className="p-1 rounded hover:bg-slate-100" title="Edit"><Pencil size={14} /></button>
                    <button type="button" onClick={() => del(r.lot)} className="p-1 rounded hover:bg-red-50 text-red-700" title="Delete"><Trash2 size={14} /></button>
                  </td>
                </tr>
              ))}
            </tbody>
          </RegTable>
        )}
        <div className="mt-2 text-[11px] text-slate-500 flex flex-wrap gap-3">
          <span><Badge tone="amber">Yellow</Badge> type here</span>
          <span><Badge>Grey</Badge> automatic</span>
        </div>
      </Card>
    </div>
  );
}
