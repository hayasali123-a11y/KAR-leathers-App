import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { useStore } from "@/lib/kar/store";
import { tally } from "@/lib/kar/derive";
import { calcBatch, validateBatchLots, separatedBatchIds, type BatchCalc } from "@/lib/kar/recipe";
import { onHotkeys, useExportKey } from "@/lib/kar/shortcuts";
import { computeAutoDates, type AutoDates } from "@/lib/kar/dates";
import { fmtDate, monthOf, todayISO, weekdayName } from "@/lib/kar/dates";
import { nextBatchNumber } from "@/lib/kar/codes";
import { num, fmtNum, downloadCsv } from "@/lib/kar/db";
import { newId } from "@/lib/kar/store";
import { appConfirm } from "@/components/confirm-provider";
import { Badge, Btn, Card, Empty, Field, Modal, PageHead, PrintButton, RegTable, YDate, YInput, YSelect, Calc, useMonth, cx } from "@/components/kar/ui";
import type { Batch, BatchLot, OpDateField, Row } from "@/lib/kar/types";
import { Download, Pencil, Plus, Trash2 } from "lucide-react";

const OP_FIELDS: { field: OpDateField; auto: keyof AutoDates; label: string; short: string }[] = [
  { field: "pasting_date", auto: "pasting_date", label: "Pasting", short: "Paste" },
  { field: "liming_date", auto: "liming_date", label: "Liming", short: "Lime" },
  { field: "reliming_date", auto: "reliming_date", label: "Re-Liming", short: "Re-Lime" },
  { field: "deliming_date", auto: "deliming_date", label: "De-Liming", short: "De-Lime" },
  { field: "washing_date", auto: "washing_date", label: "Washing", short: "Wash" },
  { field: "pickling_date", auto: "pickling_date", label: "Pickling", short: "Pickle" },
  { field: "tanning_date", auto: "tanning_date", label: "Tanning", short: "Tan" },
  { field: "myrobing_date", auto: "myrobing_date", label: "Myrobing", short: "Myrobe" },
  { field: "oiling_date", auto: "oiling_date", label: "Oiling", short: "Oil" },
];

type EditorState = {
  id: string | null;
  date: string;
  flesh_wt_kg: string;
  lots: { lot_key: string; pieces: string }[];
  overrides: Record<string, string>;
  tanning_drum: string;
  myrobing_drum: string;
  oiling_drum: string;
};

const blankEditor = (date: string): EditorState => ({
  id: null,
  date,
  flesh_wt_kg: "",
  lots: [{ lot_key: "", pieces: "" }, { lot_key: "", pieces: "" }, { lot_key: "", pieces: "" }],
  overrides: {},
  tanning_drum: "",
  myrobing_drum: "",
  oiling_drum: "",
});

function opsSummary(c: BatchCalc): string {
  const d = c.dates;
  return `Soak ${fmtDate(c.batch.date)}; ${OP_FIELDS.map((op) => `${op.short} ${fmtDate(d[op.auto])}`).join("; ")}`;
}

export default function Batches() {
  const { rows, upsert, upsertMany, removeMany, remove } = useStore();
  const [month, setMonth] = useMonth();
  const [editor, setEditor] = useState<EditorState | null>(null);
  const [busy, setBusy] = useState(false);
  const [showSeparated, setShowSeparated] = useState(false);

  const data = useMemo(() => tally(rows), [rows]);
  const allLots = (rows.batch_lots ?? []) as BatchLot[];
  const settingsRow = (rows.settings ?? []).find((r: any) => r.id === "app");

  const next = useMemo(() => nextBatchNumber(data.settings.batch_prefix, data.settings.batch_start, (rows.batches ?? []).map((b: any) => Number(b.batch_seq) || 0)), [data.settings, rows.batches]);

  const usedByKey = useMemo(() => {
    const m = new Map<string, number>();
    for (const bl of allLots) m.set(bl.lot_key, (m.get(bl.lot_key) ?? 0) + (Number(bl.pieces) || 0));
    return m;
  }, [allLots]);

  const monthCalcs = useMemo(() => data.calcs.filter((c) => monthOf(c.batch.date) === month), [data.calcs, month]);
  // Part 2 Log: hide batches where a part is separated (lot-key split across batches or two parts mixed in one batch) by default.
  const separatedIds = useMemo(() => separatedBatchIds(data.calcs, allLots), [data.calcs, allLots]);
  const separatedInMonth = monthCalcs.filter((c) => separatedIds.has(c.batch.id)).length;
  const visibleCalcs = showSeparated ? monthCalcs : monthCalcs.filter((c) => !separatedIds.has(c.batch.id));
  const overCount = (c: BatchCalc) => {
    let over = 0;
    for (const l of c.lots) {
      const info = c.dates ? data.keyIndex.get(l.bl.lot_key) : undefined;
      void info;
    }
    // Check each key's total use across every batch
    for (const key of new Set(c.lots.map((l) => l.bl.lot_key))) {
      const info = data.keyIndex.get(key);
      if (info && (usedByKey.get(key) ?? 0) > info.pieces) over += (usedByKey.get(key) ?? 0) - info.pieces;
    }
    return over;
  };

  const keyOptions = (editingBatchId: string | null) =>
    data.pickKeys.map((k) => {
      const usedElsewhere = allLots.filter((bl) => bl.lot_key === k.key && bl.batch_id !== editingBatchId).reduce((a, bl) => a + (Number(bl.pieces) || 0), 0);
      const avail = Math.max(0, k.pieces - usedElsewhere);
      return { value: k.key, label: `${k.key} — ${k.pieces} pcs soaked, ${avail} pcs free, avg ${fmtNum(k.avg, 2)} kg/pc` };
    });

  const startNew = () => setEditor(blankEditor(todayISO()));

  // Keyboard shortcuts: N = new batch, S = show/hide separated batches (when no dialog is open).
  useEffect(() => {
    return onHotkeys((e) => {
      if (e.altKey || e.shiftKey || editor) return;
      const k = e.key.toLowerCase();
      if (k === "n") {
        e.preventDefault();
        startNew();
      } else if (k === "s") {
        e.preventDefault();
        setShowSeparated((v) => !v);
      }
    });
  }, [editor]);

  const startEdit = (c: BatchCalc) => {
    const mine = allLots.filter((bl) => bl.batch_id === c.batch.id).sort((a, b) => (a.position ?? 0) - (b.position ?? 0));
    const lots = [0, 1, 2].map((i) => ({ lot_key: mine[i]?.lot_key ?? "", pieces: mine[i] ? String(mine[i].pieces ?? "") : "" }));
    const overrides: Record<string, string> = {};
    for (const op of OP_FIELDS) {
      const v = (c.batch as any)[op.field];
      if (v) overrides[op.field] = v;
    }
    setEditor({
      id: c.batch.id,
      date: c.batch.date ?? "",
      flesh_wt_kg: String(c.batch.flesh_wt_kg ?? ""),
      lots,
      overrides,
      tanning_drum: c.batch.tanning_drum ?? "",
      myrobing_drum: c.batch.myrobing_drum ?? "",
      oiling_drum: c.batch.oiling_drum ?? "",
    });
  };

  // Live preview inside the editor
  const preview = useMemo(() => {
    if (!editor) return null;
    const existing = editor.id ? data.calcs.find((c) => c.batch.id === editor.id) : null;
    const batchSeq = existing?.batch.batch_seq ?? next.seq;
    const batch_no = existing?.batch.batch_no ?? next.batch_no;
    const overrides: Record<string, string> = {};
    for (const op of OP_FIELDS) if (editor.overrides[op.field]) overrides[op.field] = editor.overrides[op.field];
    const tempBatch: Batch = {
      id: editor.id ?? "__new__",
      batch_no,
      batch_seq: batchSeq,
      date: editor.date,
      flesh_wt_kg: num(editor.flesh_wt_kg),
      ...overrides,
    } as Batch;
    const tempLots: BatchLot[] = editor.lots
      .filter((l) => l.lot_key)
      .map((l, i) => {
        const info = data.keyIndex.get(l.lot_key);
        return {
          id: `tmp${i}`, batch_id: tempBatch.id, lot_key: l.lot_key, lot_id: info?.lot_id ?? "", lot_no: info?.lot_no ?? "",
          soak_date: info?.soak_date ?? "", part: info?.part ?? "", grade: (info?.grade ?? "I") as any, pieces: num(l.pieces), position: i + 1,
        };
      });
    const calc = calcBatch(tempBatch, tempLots, data.keyIndex);
    calc.dates = computeAutoDates(editor.date, data.holidays, tempBatch as any);
    const validation = editor.date ? validateBatchLots(editor.lots.filter((l) => l.lot_key).map((l) => ({ lot_key: l.lot_key, pieces: num(l.pieces) })), data.keyIndex, allLots, editor.id) : { ok: false, errors: ["Enter the soaking date."], warnings: [] };
    const dupes = editor.lots.filter((l) => l.lot_key).map((l) => l.lot_key);
    if (new Set(dupes).size !== dupes.length) validation.errors.push("A lot-key is chosen twice in this batch.");
    return { calc, validation, batch_no, batchSeq };
  }, [editor, data, allLots, next]);

  const save = async () => {
    if (!editor || !preview) return;
    if (!editor.date) return toast.error("Enter the soaking date.");
    if (!preview.validation.ok) return toast.error(preview.validation.errors[0]);
    if (editor.id && Number(editor.flesh_wt_kg) <= 0 && editor.flesh_wt_kg !== "") return toast.error("Flesh weight must be more than 0.");
    setBusy(true);
    try {
      const id = editor.id ?? newId();
      const existing = editor.id ? data.calcs.find((c) => c.batch.id === editor.id) : null;
      const seqInfo = existing ? { seq: existing.batch.batch_seq, batch_no: existing.batch.batch_no } : nextBatchNumber(data.settings.batch_prefix, data.settings.batch_start, (rows.batches ?? []).map((b: any) => Number(b.batch_seq) || 0));
      const batchRow: Record<string, any> = {
        id,
        batch_no: seqInfo.batch_no,
        batch_seq: seqInfo.seq,
        date: editor.date,
        flesh_wt_kg: num(editor.flesh_wt_kg),
        tanning_drum: editor.tanning_drum.trim(),
        myrobing_drum: editor.myrobing_drum.trim(),
        oiling_drum: editor.oiling_drum.trim(),
      };
      for (const op of OP_FIELDS) batchRow[op.field] = editor.overrides[op.field] || null;
      await upsert("batches", batchRow);
      const oldIds = allLots.filter((bl) => bl.batch_id === id).map((bl) => bl.id);
      if (oldIds.length) await removeMany("batch_lots", oldIds);
      const newLots = editor.lots
        .filter((l) => l.lot_key)
        .map((l, i) => {
          const info = data.keyIndex.get(l.lot_key)!;
          return {
            batch_id: id, lot_key: l.lot_key, lot_id: info.lot_id, lot_no: info.lot_no, soak_date: info.soak_date,
            part: info.part, grade: info.grade, pieces: Math.round(num(l.pieces)), position: i + 1,
          };
        });
      await upsertMany("batch_lots", newLots);
      toast.success(editor.id ? `Batch ${seqInfo.batch_no} updated` : `Batch ${seqInfo.batch_no} saved`);
      setEditor(null);
    } finally {
      setBusy(false);
    }
  };

  const del = async (c: BatchCalc) => {
    if (!(await appConfirm({ title: `Delete batch ${c.batch.batch_no}?`, description: "Its lot lines are removed too. Batch numbers are never reused.", destructive: true, confirmText: "Delete" }))) return;
    await removeMany("batch_lots", allLots.filter((bl) => bl.batch_id === c.batch.id).map((bl) => bl.id));
    await remove("batches", c.batch.id);
    toast.success(`Batch ${c.batch.batch_no} deleted`);
  };

  const exportCsv = () =>
    downloadCsv(
      `batch-entry-${month}`,
      visibleCalcs.map((c) => ({
        batch_no: c.batch.batch_no, nth_of_date: c.nth_of_date, soak_date: fmtDate(c.batch.date),
        lot_1: c.lots[0]?.bl.lot_key ?? "", pieces_1: c.lots[0]?.bl.pieces ?? "",
        lot_2: c.lots[1]?.bl.lot_key ?? "", pieces_2: c.lots[1]?.bl.pieces ?? "",
        lot_3: c.lots[2]?.bl.lot_key ?? "", pieces_3: c.lots[2]?.bl.pieces ?? "",
        grades: c.gradesLabel, total_pieces: c.total_pieces, soaking_wt_kg: fmtNum(c.soaking_wt, 2), flesh_wt_kg: fmtNum(c.flesh_wt, 2),
        flesh_pct: fmtNum(c.flesh_pct, 2), check: overCount(c) > 0 ? `OVER by ${overCount(c)}` : "OK",
        ...Object.fromEntries(OP_FIELDS.map((op) => [op.field, fmtDate(c.dates[op.auto])])),
        tanning_drum: c.batch.tanning_drum ?? "", myrobing_drum: c.batch.myrobing_drum ?? "", oiling_drum: c.batch.oiling_drum ?? "",
      })),
    );

  useExportKey(exportCsv);

  const set = (patch: Partial<EditorState>) => setEditor((e) => (e ? { ...e, ...patch } : e));
  const setLot = (i: number, patch: Partial<{ lot_key: string; pieces: string }>) =>
    setEditor((e) => (e ? { ...e, lots: e.lots.map((l, j) => (j === i ? { ...l, ...patch } : l)) } : e));

  return (
    <div>
      <PageHead
        title="Batch Entry (Part 2 Log)"
        sub="One row per physical batch. Mixed grades are allowed: pick up to 3 lot-keys and type the pieces. Batch numbers are unique and never reused. Operation dates fill automatically for new rows; type a date to override it."
        month={month}
        onMonth={setMonth}
      >
        <Btn onClick={startNew}><Plus size={15} /> New batch</Btn>
        <PrintButton />
        <Btn variant="outline" onClick={exportCsv}><Download size={15} /> CSV</Btn>
      </PageHead>

      <Card title={`Batches soaked in ${month} (${visibleCalcs.length}${separatedInMonth && !showSeparated ? ` of ${monthCalcs.length}` : ""})`} sub={`Next batch number: ${next.batch_no} (prefix "${data.settings.batch_prefix}", series from ${data.settings.batch_start}) · N = new batch · S = show separated · E = CSV`} className="print-area">
        <div className="hidden print:block mb-2 font-bold">K.A.R. Leathers (P) Ltd., Dindigul — Batch Entry (Part 2 Log) — {month}</div>
        <div className="no-print mb-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#e8e2d6] bg-[#fbfaf7] px-3 py-2 text-xs text-slate-600">
          <label className="inline-flex items-center gap-2 font-medium text-slate-700">
            <input type="checkbox" checked={showSeparated} onChange={(e) => setShowSeparated(e.target.checked)} className="h-3.5 w-3.5 accent-[#215940]" />
            Show separated (split) batches ({separatedInMonth})
          </label>
          <span>
            {showSeparated
              ? "Showing all batches in this month."
              : `Showing only batches that are not separated (no lot-key split across batches, no two parts mixed). ${separatedInMonth} separated batch(es) hidden.`}
          </span>
        </div>
        {monthCalcs.length === 0 ? (
          <Empty>No batches in this month. Click "New batch" or press N to enter one.</Empty>
        ) : visibleCalcs.length === 0 ? (
          <Empty>All {monthCalcs.length} batch(es) in this month have separated parts and are hidden. Tick "Show separated (split) batches" to see them.</Empty>
        ) : (
          <RegTable>
            <thead>
              <tr>
                <th>Batch no.</th><th>nth of date</th><th>Soak date</th><th>Lot-keys &amp; pieces</th><th>Grades</th>
                <th className="text-right">Pcs</th><th className="text-right">Soaking wt kg</th><th className="text-right">Flesh wt kg</th><th className="text-right">Flesh %</th>
                <th>Check</th><th>Operations &amp; dates</th><th className="no-print">Actions</th>
              </tr>
            </thead>
            <tbody>
              {visibleCalcs.map((c) => {
                const over = overCount(c);
                return (
                  <tr key={c.batch.id}>
                    <td className="font-bold whitespace-nowrap">{c.batch.batch_no}</td>
                    <td className="text-center">{c.nth_of_date}</td>
                    <td className="whitespace-nowrap">{fmtDate(c.batch.date)}<div className="text-[10px] text-slate-500">{weekdayName(c.batch.date)}</div></td>
                    <td>
                      {c.lots.map((l) => (
                        <div key={l.bl.id} className="whitespace-nowrap"><span className="font-mono text-[11px]">{l.bl.lot_key}</span> × <b>{l.bl.pieces}</b></div>
                      ))}
                      {c.lots.length === 0 && <span className="text-slate-400">—</span>}
                    </td>
                    <td>{c.gradesLabel}</td>
                    <td className="text-right tabular-nums">{c.total_pieces}</td>
                    <td className="text-right tabular-nums">{fmtNum(c.soaking_wt, 2)}</td>
                    <td className="text-right tabular-nums">{fmtNum(c.flesh_wt, 2)}</td>
                    <td className="text-right tabular-nums">{fmtNum(c.flesh_pct, 2)}%</td>
                    <td>{over > 0 ? <Badge tone="red">OVER by {over}</Badge> : c.lots.some((l) => !l.info) ? <Badge tone="red">Lot-key missing</Badge> : <Badge tone="green">OK</Badge>}</td>
                    <td className="text-[11px] min-w-[260px]">{opsSummary(c)}</td>
                    <td className="no-print whitespace-nowrap">
                      <button type="button" onClick={() => startEdit(c)} className="p-1 rounded hover:bg-slate-100" title="Edit"><Pencil size={14} /></button>
                      <button type="button" onClick={() => del(c)} className="p-1 rounded hover:bg-red-50 text-red-700" title="Delete"><Trash2 size={14} /></button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </RegTable>
        )}
      </Card>

      <Modal
        open={!!editor}
        title={editor?.id ? `Edit batch ${data.calcs.find((c) => c.batch.id === editor.id)?.batch.batch_no ?? ""}` : `New batch — ${next.batch_no}`}
        onClose={() => setEditor(null)}
        wide
        footer={
          <>
            <Btn variant="outline" onClick={() => setEditor(null)}>Cancel</Btn>
            <Btn onClick={save} disabled={busy || !preview?.validation.ok}>{editor?.id ? "Update batch" : "Save batch"}</Btn>
          </>
        }
      >
        {editor && preview && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
              <Field label="Soaking date">
                <YDate type="date" value={editor.date} onChange={(e) => set({ date: e.target.value })} />
              </Field>
              <Field label="Batch no. (auto)">
                <Calc className="font-bold">{preview.batch_no}</Calc>
              </Field>
              <Field label="Flesh wt (kg)">
                <YInput type="number" inputMode="decimal" step="0.01" value={editor.flesh_wt_kg} onChange={(e) => set({ flesh_wt_kg: e.target.value })} placeholder="e.g. 1450" />
              </Field>
              <Field label="Total pieces (auto)">
                <Calc>{preview.calc.total_pieces}</Calc>
              </Field>
              <Field label="Soaking wt kg (auto)">
                <Calc>{fmtNum(preview.calc.soaking_wt, 2)}</Calc>
              </Field>
            </div>

            <div>
              <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 mb-1">Lot-keys for this batch (up to 3; mixed grades allowed)</div>
              <div className="space-y-2">
                {editor.lots.map((l, i) => {
                  const info = data.keyIndex.get(l.lot_key);
                  const usedElsewhere = allLots.filter((bl) => bl.lot_key === l.lot_key && bl.batch_id !== editor.id).reduce((a, bl) => a + (Number(bl.pieces) || 0), 0);
                  const avail = info ? Math.max(0, info.pieces - usedElsewhere) : 0;
                  const pcs = num(l.pieces);
                  return (
                    <div key={i} className="grid grid-cols-12 gap-2 items-end">
                      <div className="col-span-12 md:col-span-6">
                        <Field label={`Lot-key ${i + 1}`}>
                          <YSelect value={l.lot_key} onChange={(e) => setLot(i, { lot_key: e.target.value })} placeholder="Pick key (lot + part + grade)" options={keyOptions(editor.id)} />
                        </Field>
                      </div>
                      <div className="col-span-5 md:col-span-2">
                        <Field label="Pieces">
                          <YInput type="number" inputMode="numeric" min={1} value={l.pieces} onChange={(e) => setLot(i, { pieces: e.target.value })} />
                        </Field>
                      </div>
                      <div className="col-span-4 md:col-span-2">
                        <Field label="Soaking wt (auto)">
                          <Calc className={cx(pcs > avail && l.lot_key ? "!bg-red-100 !border-red-400" : "")}>{fmtNum(info ? pcs * info.avg : 0, 2)}</Calc>
                        </Field>
                      </div>
                      <div className="col-span-3 md:col-span-2 text-[11px] pb-1.5 leading-tight">
                        {info ? (
                          <span className={pcs > avail ? "text-red-700 font-semibold" : "text-slate-600"}>
                            {avail} pcs free<br />avg {fmtNum(info.avg, 2)} kg/pc
                          </span>
                        ) : (
                          <span className="text-slate-400">—</span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-2 md:grid-cols-4 gap-2 text-xs">
              <div className="rounded bg-slate-100 border border-slate-300 px-2 py-1.5">Grades: <b>{preview.calc.gradesLabel || "—"}</b></div>
              <div className="rounded bg-slate-100 border border-slate-300 px-2 py-1.5">Soaking wt: <b>{fmtNum(preview.calc.soaking_wt, 2)}</b></div>
              <div className="rounded bg-slate-100 border border-slate-300 px-2 py-1.5">Flesh wt: <b>{fmtNum(preview.calc.flesh_wt, 2)}</b></div>
              <div className="rounded bg-slate-100 border border-slate-300 px-2 py-1.5">Flesh %: <b>{fmtNum(preview.calc.flesh_pct, 2)}%</b></div>
            </div>

            {preview.validation.errors.length > 0 && (
              <div className="rounded border border-red-300 bg-red-50 text-red-800 text-xs px-3 py-2">
                {preview.validation.errors.map((e, i) => <div key={i}>• {e}</div>)}
              </div>
            )}

            <div>
              <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 mb-1">Operation dates — grey is automatic; yellow overrides it. Clear the yellow box to go back to automatic.</div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                {OP_FIELDS.map((op) => {
                  const auto = preview.calc.dates[op.auto];
                  const ov = editor.overrides[op.field] ?? "";
                  return (
                    <div key={op.field} className="rounded border border-slate-200 p-2">
                      <div className="flex items-center justify-between mb-1">
                        <span className="text-xs font-semibold">{op.label}</span>
                        <span className="text-[11px] text-slate-600">Auto: <b>{fmtDate(auto)}</b></span>
                      </div>
                      <div className="flex gap-1">
                        <YDate
                          type="date"
                          value={ov}
                          onChange={(e) => setEditor((ed) => (ed ? { ...ed, overrides: { ...ed.overrides, [op.field]: e.target.value } } : ed))}
                          className={cx(ov ? "" : "!bg-slate-100 !border-slate-300")}
                        />
                        {ov && (
                          <button type="button" className="text-[11px] px-1.5 rounded border border-slate-300 hover:bg-slate-50" onClick={() => setEditor((ed) => (ed ? { ...ed, overrides: { ...ed.overrides, [op.field]: "" } } : ed))} title="Back to automatic">
                            Clear
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-3 gap-3">
              <Field label="Tanning drum no."><YInput value={editor.tanning_drum} onChange={(e) => set({ tanning_drum: e.target.value })} placeholder="e.g. 3" /></Field>
              <Field label="Myrobing drum no."><YInput value={editor.myrobing_drum} onChange={(e) => set({ myrobing_drum: e.target.value })} placeholder="e.g. 3" /></Field>
              <Field label="Oiling drum no."><YInput value={editor.oiling_drum} onChange={(e) => set({ oiling_drum: e.target.value })} placeholder="e.g. 5" /></Field>
            </div>
            {settingsRow && <div className="text-[11px] text-slate-400">Batch numbering: prefix {data.settings.batch_prefix}, start {data.settings.batch_start}. Change it in Tannery Masters → Batch numbering.</div>}
          </div>
        )}
      </Modal>
    </div>
  );
}
