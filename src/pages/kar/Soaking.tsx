import { useMemo, useState } from "react";
import { toast } from "sonner";
import { useStore, useTable } from "@/lib/kar/store";
import { lotSummary, soakingMeta } from "@/lib/kar/recipe";
import { fmtDate, monthOf, todayISO } from "@/lib/kar/dates";
import { num, downloadCsv, fmtNum } from "@/lib/kar/db";
import { useExportKey, useNewKey } from "@/lib/kar/shortcuts";
import { appConfirm } from "@/components/confirm-provider";
import { Badge, Btn, Card, Empty, Field, PageHead, PrintButton, RegTable, YDate, YInput, YSelect, useMonth } from "@/components/kar/ui";
import { GRADES, type Lot, type Soaking, type Row } from "@/lib/kar/types";
import { Download, Pencil, Plus, Trash2 } from "lucide-react";

type FormState = { date: string; lot_id: string; grade: string; pieces: string; soaking_wt_kg: string };
const blank = (date: string): FormState => ({ date, lot_id: "", grade: "", pieces: "", soaking_wt_kg: "" });

export default function SoakingLog() {
  const { upsert, remove } = useStore();
  const lots = useTable<Lot>("lots");
  const soakings = useTable<Soaking>("soakings");
  const [month, setMonth] = useMonth();
  const [form, setForm] = useState<FormState>(() => blank(todayISO()));
  const [editingId, setEditingId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const lotMap = useMemo(() => new Map(lots.map((l) => [l.id, l])), [lots]);
  const metaBySoaking = useMemo(() => new Map(soakingMeta(soakings).map((m) => [m.id, m])), [soakings]);
  const monthRows = useMemo(
    () =>
      soakings
        .filter((s) => monthOf(s.date) === month)
        .sort((a, b) => (a.date || "").localeCompare(b.date || "") || String(a.lot_no).localeCompare(String(b.lot_no)) || GRADES.indexOf(a.grade) - GRADES.indexOf(b.grade))
        .map((s) => metaBySoaking.get(s.id)!)
        .filter(Boolean),
    [soakings, month, metaBySoaking],
  );

  const set = (patch: Partial<FormState>) => setForm((f) => ({ ...f, ...patch }));

  // Live preview: part letter and pick key for the date being typed
  const preview = useMemo(() => {
    if (!form.lot_id || !form.date) return null;
    const lot = lotMap.get(form.lot_id);
    if (!lot) return null;
    const fake: Soaking = { id: "__preview__", date: form.date, lot_id: form.lot_id, lot_no: lot.lot_no, grade: (form.grade || "I") as any, pieces: num(form.pieces), soaking_wt_kg: num(form.soaking_wt_kg) };
    const list = [...soakings.filter((s) => s.id !== editingId), fake];
    const meta = soakingMeta(list).find((m) => m.id === "__preview__")!;
    const pieces = num(form.pieces);
    return { part: meta.part, pick_key: form.grade ? meta.pick_key : `${lot.lot_no} ${meta.part} <grade>`, avg_lb_pc: pieces > 0 ? (num(form.soaking_wt_kg) * 2.2046) / pieces : 0 };
  }, [form, lots, soakings, editingId, lotMap]);

  const availableForLot = (lotId: string, excludeId: string | null) => {
    const lot = lotMap.get(lotId);
    if (!lot) return 0;
    const soaked = soakings.filter((s) => s.lot_id === lotId && s.id !== excludeId).reduce((a, s) => a + num(s.pieces), 0);
    return num(lot.total_pieces) - soaked;
  };

  const startEdit = (s: Soaking) => {
    setEditingId(s.id);
    setForm({ date: s.date ?? "", lot_id: s.lot_id ?? "", grade: s.grade ?? "", pieces: String(s.pieces ?? ""), soaking_wt_kg: String(s.soaking_wt_kg ?? "") });
    window.scrollTo({ top: 0, behavior: "smooth" });
  };
  const reset = () => {
    setEditingId(null);
    setForm(blank(todayISO()));
  };
  const newSoaking = () => {
    reset();
    window.scrollTo({ top: 0, behavior: "smooth" });
    setTimeout(() => document.getElementById("soaking-lot")?.focus(), 0);
  };

  const save = async () => {
    const lot = lotMap.get(form.lot_id);
    if (!form.date) return toast.error("Enter the soaking date.");
    if (!lot) return toast.error("Select the lot.");
    if (!form.grade) return toast.error("Select the grade.");
    const pieces = num(form.pieces);
    const wt = num(form.soaking_wt_kg);
    if (!(pieces > 0)) return toast.error("Pieces must be more than 0.");
    if (pieces > availableForLot(form.lot_id, editingId)) return toast.error(`Only ${availableForLot(form.lot_id, editingId)} pieces of lot ${lot.lot_no} are left to soak.`);
    if (!(wt > 0)) return toast.error("Enter the soaking weight in kg.");
    setBusy(true);
    try {
      await upsert("soakings", {
        id: editingId ?? undefined,
        date: form.date,
        lot_id: lot.id,
        lot_no: lot.lot_no,
        grade: form.grade,
        pieces: Math.round(pieces),
        soaking_wt_kg: wt,
      });
      toast.success(editingId ? "Soaking updated" : `Soaking saved — ${lot.lot_no} ${preview?.part ?? ""} ${form.grade}`);
      setForm(blank(form.date));
      setEditingId(null);
    } finally {
      setBusy(false);
    }
  };

  const del = async (s: Soaking) => {
    const used = false;
    if (used) return;
    if (!(await appConfirm({ title: `Delete soaking of ${s.lot_no} (${fmtDate(s.date)})?`, description: "If a batch already uses this lot-key, fix the batch first.", destructive: true, confirmText: "Delete" }))) return;
    await remove("soakings", s.id);
    if (editingId === s.id) reset();
  };

  const totals = monthRows.reduce((a, r) => ({ pieces: a.pieces + num(r.pieces), wt: a.wt + num(r.soaking_wt_kg) }), { pieces: 0, wt: 0 });

  const exportCsv = () =>
    downloadCsv(
      `soaking-log-${month}`,
      monthRows.map((r) => ({
        date: fmtDate(r.date), lot_no: r.lot_no, part: r.part, grade: r.grade, pick_key: r.pick_key, pieces: r.pieces,
        soaking_wt_kg: r.soaking_wt_kg, avg_lb_pc: fmtNum(r.avg_lb_pc, 3),
      })),
    );

  useNewKey(newSoaking);
  useExportKey(exportCsv);

  const lotOptions = lots
    .filter((l) => l.id === form.lot_id || availableForLot(l.id, editingId) > 0)
    .sort((a, b) => String(a.lot_no).localeCompare(String(b.lot_no)))
    .map((l) => ({ value: l.id, label: `${l.lot_no} — balance ${availableForLot(l.id, editingId)} pcs (${l.hide_supplier_name || "no supplier"})` }));

  return (
    <div>
      <PageHead
        title="Soaking Log"
        sub='Step 2: on the day of soaking add the lot, grade, pieces and soaking weight. Same lot + same date = same part letter (L61 A); a new date gets the next letter. "Pick key" is used in Batch Entry. N = new soaking · E = CSV.'
        month={month}
        onMonth={setMonth}
      >
        <PrintButton />
        <Btn variant="outline" onClick={exportCsv}><Download size={15} /> CSV</Btn>
      </PageHead>

      <Card title={editingId ? "Edit soaking" : "New soaking"} className="mb-4 no-print" sub="Weekday and part letter fill in automatically.">
        <div className="grid grid-cols-2 md:grid-cols-7 gap-3">
          <Field label="Soaking date">
            <YDate type="date" value={form.date} onChange={(e) => set({ date: e.target.value })} />
          </Field>
          <Field label="Lot" className="col-span-2">
            <YSelect id="soaking-lot" value={form.lot_id} onChange={(e) => set({ lot_id: e.target.value })} placeholder="Select lot" options={lotOptions} />
          </Field>
          <Field label="Grade">
            <YSelect value={form.grade} onChange={(e) => set({ grade: e.target.value })} placeholder="Grade" options={GRADES.map((g) => ({ value: g, label: g }))} />
          </Field>
          <Field label="Pieces">
            <YInput type="number" inputMode="numeric" min={1} value={form.pieces} onChange={(e) => set({ pieces: e.target.value })} />
          </Field>
          <Field label="Soaking wt (kg)">
            <YInput type="number" inputMode="decimal" step="0.01" value={form.soaking_wt_kg} onChange={(e) => set({ soaking_wt_kg: e.target.value })} />
          </Field>
          <div className="flex items-end gap-2">
            <Btn onClick={save} disabled={busy}><Plus size={15} /> {editingId ? "Update" : "Save"}</Btn>
            {editingId && <Btn variant="outline" onClick={reset}>Cancel</Btn>}
          </div>
        </div>
        <div className="mt-3 grid grid-cols-2 md:grid-cols-5 gap-2 text-xs">
          <div className="rounded bg-slate-100 border border-slate-300 px-2 py-1.5">Part: <b>{preview?.part || "—"}</b></div>
          <div className="rounded bg-slate-100 border border-slate-300 px-2 py-1.5 md:col-span-2">Pick key: <b>{preview?.pick_key || "—"}</b></div>
          <div className="rounded bg-slate-100 border border-slate-300 px-2 py-1.5">Avg lb/pc: <b>{preview && preview.avg_lb_pc > 0 ? fmtNum(preview.avg_lb_pc, 3) : "—"}</b></div>
          <div className="rounded bg-slate-100 border border-slate-300 px-2 py-1.5">
            Day: <b>{form.date ? fmtDate(form.date) : "—"}</b>
          </div>
        </div>
      </Card>

      <Card title={`Soakings — ${month} (${monthRows.length})`} className="print-area">
        <div className="hidden print:block mb-2 font-bold">K.A.R. Leathers (P) Ltd., Dindigul — Soaking Log — {month}</div>
        {monthRows.length === 0 ? (
          <Empty>No soakings in this month.</Empty>
        ) : (
          <RegTable>
            <thead>
              <tr>
                <th>Date</th><th>Lot</th><th>Part</th><th>Grade</th><th>Pick key</th><th className="text-right">Pieces</th>
                <th className="text-right">Soaking wt kg</th><th className="text-right">Avg kg/pc</th><th className="text-right">Avg lb/pc</th><th className="no-print">Actions</th>
              </tr>
            </thead>
            <tbody>
              {monthRows.map((r) => (
                <tr key={r.id}>
                  <td className="whitespace-nowrap">{fmtDate(r.date)}</td>
                  <td className="font-semibold">{r.lot_no}</td>
                  <td>{r.part}</td>
                  <td>{r.grade}</td>
                  <td className="font-mono text-[11px]">{r.pick_key}</td>
                  <td className="text-right tabular-nums">{num(r.pieces).toLocaleString("en-IN")}</td>
                  <td className="text-right tabular-nums">{fmtNum(r.soaking_wt_kg, 2)}</td>
                  <td className="text-right tabular-nums">{fmtNum(num(r.pieces) > 0 ? num(r.soaking_wt_kg) / num(r.pieces) : 0, 3)}</td>
                  <td className="text-right tabular-nums">{fmtNum(r.avg_lb_pc, 3)}</td>
                  <td className="no-print whitespace-nowrap">
                    <button type="button" onClick={() => startEdit(r)} className="p-1 rounded hover:bg-slate-100" title="Edit"><Pencil size={14} /></button>
                    <button type="button" onClick={() => del(r)} className="p-1 rounded hover:bg-red-50 text-red-700" title="Delete"><Trash2 size={14} /></button>
                  </td>
                </tr>
              ))}
              <tr className="bg-slate-50 font-bold">
                <td colSpan={5}>Total for {month}</td>
                <td className="text-right tabular-nums">{totals.pieces.toLocaleString("en-IN")}</td>
                <td className="text-right tabular-nums">{fmtNum(totals.wt, 2)}</td>
                <td colSpan={3}></td>
              </tr>
            </tbody>
          </RegTable>
        )}
        <div className="mt-2 text-[11px] text-slate-500 flex gap-3 items-center">
          <Badge tone="amber">Yellow</Badge> type <Badge>Grey</Badge> automatic
        </div>
      </Card>
    </div>
  );
}
