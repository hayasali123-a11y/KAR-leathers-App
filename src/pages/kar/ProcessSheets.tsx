import { useEffect, useMemo, useState, type ReactNode } from "react";
import { useStore } from "@/lib/kar/store";
import { tally, fifoBase } from "@/lib/kar/derive";
import { buildProcessSheet, separatedBatchIds, type ProcessSheetData, type SheetStage } from "@/lib/kar/recipe";
import { runFifo, allocationLabel, allocationSupplier } from "@/lib/kar/fifo";
import { fmtDate, monthOf, todayISO } from "@/lib/kar/dates";
import { fmtNum, fmtChem } from "@/lib/kar/db";
import { kgDpText } from "@/lib/kar/codes";
import { onHotkeys } from "@/lib/kar/shortcuts";
import { Badge, Card, Empty, Field, PageHead, PrintButton, YSelect, useMonth, cx } from "@/components/kar/ui";
import type { BatchCalc } from "@/lib/kar/recipe";
import type { PhMaster } from "@/lib/kar/types";

const TANNING_DRUM_STAGES = new Set(["tanning", "myrobing", "oiling"]);

export default function ProcessSheets() {
  const { rows } = useStore();
  const [month, setMonth] = useMonth();
  const [soakDate, setSoakDate] = useState("");
  const [batchId, setBatchId] = useState("");

  const data = useMemo(() => tally(rows), [rows]);
  const phMaster = (rows.ph_master ?? []) as PhMaster[];
  const today = todayISO();
  const fifo = useMemo(() => runFifo({ ...fifoBase(rows, data), asOf: today }), [rows, data, today]);

  // Only real batches (at least one lot line) with no separated part belong on a process sheet.
  const monthCalcs = useMemo(() => {
    const separated = separatedBatchIds(data.calcs, (rows.batch_lots ?? []) as any[]);
    return data.calcs.filter((c) => monthOf(c.batch.date) === month && c.lots.length > 0 && !separated.has(c.batch.id));
  }, [data.calcs, month, rows.batch_lots]);

  const datesInMonth = useMemo(() => {
    const m = new Map<string, number>();
    for (const c of monthCalcs) m.set(c.batch.date, (m.get(c.batch.date) ?? 0) + 1);
    return [...m.entries()].sort((a, b) => a[0].localeCompare(b[0]));
  }, [monthCalcs]);

  useEffect(() => {
    if (!datesInMonth.some(([d]) => d === soakDate)) setSoakDate(datesInMonth[0]?.[0] ?? "");
  }, [datesInMonth, soakDate]);

  const dayList = useMemo(() => monthCalcs.filter((c) => c.batch.date === soakDate), [monthCalcs, soakDate]);
  useEffect(() => {
    if (!dayList.some((c) => c.batch.id === batchId)) setBatchId(dayList[0]?.batch.id ?? "");
  }, [dayList, batchId]);

  const calc = dayList.find((c) => c.batch.id === batchId) ?? dayList[0] ?? null;
  const nOfDay = calc ? dayList.findIndex((c) => c.batch.id === calc.batch.id) + 1 : 0;
  const sheet = useMemo(
    () => (calc ? buildProcessSheet(calc, data.recipes, data.chemicals, phMaster, (rows.lots ?? []) as any[]) : null),
    [calc, data.recipes, data.chemicals, phMaster, rows.lots],
  );

  // Keyboard: ←/→ batch of the day, ↑/↓ soaking date (P = print is global).
  useEffect(() => {
    return onHotkeys((e) => {
      if (e.altKey) return;
      if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
        if (!dayList.length) return;
        e.preventDefault();
        const i = Math.max(0, dayList.findIndex((c) => c.batch.id === calc?.batch.id));
        const n = (i + (e.key === "ArrowRight" ? 1 : -1) + dayList.length) % dayList.length;
        setBatchId(dayList[n].batch.id);
      } else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        if (!datesInMonth.length) return;
        e.preventDefault();
        const i = Math.max(0, datesInMonth.findIndex(([d]) => d === soakDate));
        const n = (i + (e.key === "ArrowDown" ? 1 : -1) + datesInMonth.length) % datesInMonth.length;
        setSoakDate(datesInMonth[n][0]);
        setBatchId("");
      }
    });
  }, [dayList, datesInMonth, soakDate, calc]);

  const allBatchOptions = monthCalcs.map((c) => ({
    value: c.batch.id,
    label: `${c.batch.batch_no} — ${fmtDate(c.batch.date)} — ${c.gradesLabel || "no grade"}`,
  }));

  return (
    <div>
      <PageHead
        title="Process Sheets"
        sub={`One A4 set per batch: Sheet 1 Soaking → Pickling, Sheet 2 Tanning, Myrobing, Re-Tanning & Oiling. Chemical % comes from the Recipe masters; quantities are calculated from it and rounded to ${kgDpText()} (half up) — change the rounding in Tannery Masters → Batch numbering. The actual consumption is the stock taken in FIFO. Only batches that have lot lines and no separated part are listed (a separated part is hidden in Part 2 Log too). Keys: ←/→ batch, ↑/↓ date, P print.`}
        month={month}
        onMonth={setMonth}
      >
        <PrintButton label="Print process sheets" />
      </PageHead>

      <Card className="mb-3 no-print">
        <div className="grid grid-cols-1 gap-3 lg:grid-cols-4">
          <Field label="Soaking date (in this month)">
            <YSelect
              value={soakDate}
              onChange={(e) => { setSoakDate(e.target.value); setBatchId(""); }}
              placeholder={datesInMonth.length ? "Pick a date" : "No batches in this month"}
              options={datesInMonth.map(([d, n]) => ({ value: d, label: `${fmtDate(d)} — ${n} batch(es)` }))}
            />
          </Field>
          <Field label="Batch of the day">
            <YSelect
              value={batchId}
              onChange={(e) => setBatchId(e.target.value)}
              placeholder={dayList.length ? "Pick a batch" : "No batch"}
              options={dayList.map((c, i) => ({ value: c.batch.id, label: `${i + 1} of ${dayList.length} — ${c.batch.batch_no}` }))}
            />
          </Field>
          <Field label="Or pick any batch in this month">
            <YSelect
              value=""
              onChange={(e) => {
                const c = monthCalcs.find((x) => x.batch.id === e.target.value);
                if (c) { setSoakDate(c.batch.date); setBatchId(c.batch.id); }
              }}
              placeholder={allBatchOptions.length ? "Jump to batch" : "No batch with lot lines"}
              options={allBatchOptions}
            />
          </Field>
          <div className="flex flex-wrap items-end gap-2 pb-2 text-xs text-slate-600">
            <Badge tone="amber">Yellow</Badge> type / pick
            <Badge>Grey</Badge> automatic
            {calc && <span>Batch <b>{calc.batch.batch_no}</b> · {nOfDay} of {dayList.length} on {fmtDate(soakDate)}</span>}
          </div>
        </div>
        <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-slate-500">
          <span><kbd className="rounded border border-slate-300 bg-white px-1 font-mono">←</kbd> <kbd className="rounded border border-slate-300 bg-white px-1 font-mono">→</kbd> batch of the day</span>
          <span><kbd className="rounded border border-slate-300 bg-white px-1 font-mono">↑</kbd> <kbd className="rounded border border-slate-300 bg-white px-1 font-mono">↓</kbd> soaking date</span>
          <span><kbd className="rounded border border-slate-300 bg-white px-1 font-mono">P</kbd> print</span>
          <span><kbd className="rounded border border-slate-300 bg-white px-1 font-mono">?</kbd> all shortcuts</span>
        </div>
      </Card>

      {!sheet || !calc ? (
        <div className="print-area">
          <Empty>
            {data.calcs.some((c) => monthOf(c.batch.date) === month)
              ? "No proper batch in this month. Batches without lot lines, or batches with a separated part, are not shown as process sheets — fix them in Batch Entry (or tick 'Show separated (split) batches' there to see them)."
              : "No batch found for this month. Add lots, soakings and a batch first."}
          </Empty>
        </div>
      ) : (
        <div className="print-area space-y-4 print:space-y-0">
          <SheetPage page={1} calc={calc} sheet={sheet} nOfDay={nOfDay} nOfDate={dayList.length} fifo={fifo} today={today} />
          <SheetPage page={2} calc={calc} sheet={sheet} nOfDay={nOfDay} nOfDate={dayList.length} fifo={fifo} today={today} />
        </div>
      )}
    </div>
  );
}

function SheetPage({
  page,
  calc,
  sheet,
  nOfDay,
  nOfDate,
  fifo,
  today,
}: {
  page: 1 | 2;
  calc: BatchCalc;
  sheet: ProcessSheetData;
  nOfDay: number;
  nOfDate: number;
  fifo: ReturnType<typeof runFifo>;
  today: string;
}) {
  const stages = (page === 1 ? sheet.sheet1 : sheet.sheet2).filter((s) => s.rows.length > 0);
  const total = stages.reduce((a, s) => a + s.total_chemical, 0);
  const b = calc.batch;
  return (
    <div className="a4-page bg-white border border-slate-300 rounded-md shadow-sm p-3 md:p-5 mx-auto max-w-[210mm] print:border-0 print:shadow-none print:p-0 print:max-w-none">
      <div className="text-center border-b-2 border-slate-800 pb-1 mb-2">
        <div className="text-[11px] font-semibold tracking-wide">K.A.R. LEATHERS (P) LTD., DINDIGUL</div>
        <div className="font-bold text-sm md:text-[15px]">
          {page === 1 ? "TANNERY PROCESS SHEET 1 — SOAKING TO PICKLING" : "TANNERY PROCESS SHEET 2 — TANNING, MYROBING, RE-TANNING & OILING"}
        </div>
        <div className="text-[10px] text-slate-600">
          Batch {b.batch_no} · Sheet {page} of 2 · Chemical kg rounded to 0.01 kg (2 decimals, half up)
        </div>
      </div>

      <table className="w-full text-[11px] mb-2 border-collapse">
        <tbody>
          <tr>
            <td className="py-0.5 pr-2 whitespace-nowrap"><b>Batch No:</b> <span className="text-sm font-bold">{b.batch_no}</span></td>
            <td className="py-0.5 pr-2 whitespace-nowrap"><b>Soak date:</b> {fmtDate(b.date)}</td>
            <td className="py-0.5 pr-2 whitespace-nowrap"><b>Batch:</b> {nOfDay} of {nOfDate} on this date</td>
            <td className="py-0.5 pr-2 whitespace-nowrap"><b>Grades:</b> {calc.gradesLabel || "—"}</td>
            <td className="py-0.5 pr-2 whitespace-nowrap"><b>Pieces:</b> {calc.total_pieces}</td>
            <td className="py-0.5 pr-2 whitespace-nowrap"><b>Soaking Wt:</b> {fmtNum(calc.soaking_wt, 2)} kg</td>
            <td className="py-0.5 pr-2 whitespace-nowrap"><b>Flesh Wt:</b> {fmtNum(calc.flesh_wt, 2)} kg</td>
            <td className="py-0.5 whitespace-nowrap"><b>Flesh %:</b> {fmtNum(calc.flesh_pct, 2)}%</td>
          </tr>
        </tbody>
      </table>

      {page === 1 ? (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-2 mb-2">
          <div>
            <div className="text-[10px] font-bold uppercase tracking-wide mb-0.5">Lot table</div>
            <table className="w-full text-[10px] border-collapse reg-print [&_th]:border [&_th]:border-slate-500 [&_td]:border [&_td]:border-slate-500 [&_th]:px-1 [&_th]:py-0.5 [&_th]:bg-slate-100 [&_td]:px-1 [&_td]:py-0.5">
              <thead>
                <tr><th>Lot No</th><th>Hide Supplier</th><th>Grade</th><th className="text-right">Pieces</th><th className="text-right">Soaking Wt</th><th className="text-right">Avg lb/pc</th><th className="text-right">Flesh Wt</th><th className="text-right">Flesh %</th></tr>
              </thead>
              <tbody>
                {sheet.lotRows.map((l, i) => (
                  <tr key={i}>
                    <td className="font-semibold whitespace-nowrap">{l.lot_no} <span className="font-mono font-normal text-[9px]">{l.label.replace("Soaking ", "S")}</span></td>
                    <td>{l.hide_supplier}</td>
                    <td>{l.grade}</td>
                    <td className="text-right tabular-nums">{l.pieces}</td>
                    <td className="text-right tabular-nums">{fmtNum(l.soaking_wt, 2)}</td>
                    <td className="text-right tabular-nums">{fmtNum(l.avg_lb_pc, 3)}</td>
                    <td className="text-right tabular-nums">{fmtNum(l.flesh_wt, 2)}</td>
                    <td className="text-right tabular-nums">{fmtNum(l.flesh_pct, 2)}%</td>
                  </tr>
                ))}
                <tr className="font-bold bg-slate-50">
                  <td colSpan={3}>Total</td>
                  <td className="text-right tabular-nums">{calc.total_pieces}</td>
                  <td className="text-right tabular-nums">{fmtNum(calc.soaking_wt, 2)}</td>
                  <td></td>
                  <td className="text-right tabular-nums">{fmtNum(calc.flesh_wt, 2)}</td>
                  <td className="text-right tabular-nums">{fmtNum(calc.flesh_pct, 2)}%</td>
                </tr>
              </tbody>
            </table>
          </div>
          <div>
            <div className="text-[10px] font-bold uppercase tracking-wide mb-0.5">Grade mix of this batch</div>
            <table className="w-full text-[10px] border-collapse reg-print [&_th]:border [&_th]:border-slate-500 [&_td]:border [&_td]:border-slate-500 [&_th]:px-1 [&_th]:py-0.5 [&_th]:bg-slate-100 [&_td]:px-1 [&_td]:py-0.5">
              <thead>
                <tr><th>Grade</th><th>Lots (lot-key)</th><th className="text-right">Pieces</th><th className="text-right">Soaking Wt</th><th className="text-right">Flesh Wt</th><th className="text-right">Avg lb/pc</th><th className="text-right">Flesh %</th></tr>
              </thead>
              <tbody>
                {sheet.gradeMix.map((g) => (
                  <tr key={g.grade}>
                    <td className="font-semibold">{g.grade}</td>
                    <td className="font-mono text-[9px]">{g.lots.join(", ")}</td>
                    <td className="text-right tabular-nums">{g.pieces}</td>
                    <td className="text-right tabular-nums">{fmtNum(g.soaking_wt, 2)}</td>
                    <td className="text-right tabular-nums">{fmtNum(g.flesh_wt, 2)}</td>
                    <td className="text-right tabular-nums">{fmtNum(g.avg_lb_pc, 3)}</td>
                    <td className="text-right tabular-nums">{fmtNum(g.flesh_pct, 2)}%</td>
                  </tr>
                ))}
                {sheet.gradeMix.length === 0 && <tr><td colSpan={7} className="text-center text-slate-500">No lot lines</td></tr>}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="mb-2 text-[10px] text-slate-600">
          Lot-keys: {calc.lots.map((l) => `${l.bl.lot_key} × ${l.bl.pieces}`).join(", ") || "—"}
        </div>
      )}

      {stages.map((st) => (
        <StageTable key={st.stage} stage={st} batchId={b.id} batch={b} fifo={fifo} today={today} />
      ))}
      {stages.length === 0 && <div className="text-[11px] text-slate-500 py-2">No recipe lines for this sheet.</div>}

      <div className="flex items-center justify-between border-t-2 border-slate-800 mt-2 pt-1 text-[11px] font-bold">
        <span>TOTAL CHEMICAL USED (Kg, excl. water) — Sheet {page}</span>
        <span className="tabular-nums">{fmtChem(total)} kg</span>
      </div>
      <div className="flex flex-wrap justify-between gap-3 text-[10px] mt-5">
        <span>Prepared by: __________________</span>
        <span>Checked by: __________________</span>
        <span>Approved: ____________</span>
      </div>
      <div className="text-[9px] text-slate-500 mt-1">
        Calculated recipe qty is not actual consumption. Stock batch no. and supplier come from FIFO of arrived receipts; "No stock" means the chemical was not taken. Blank underlined cells are for pen entry (physical pH, bag/batch no.).
      </div>
    </div>
  );
}

function StageTable({
  stage,
  batchId,
  batch,
  fifo,
  today,
}: {
  stage: SheetStage;
  batchId: string;
  batch: BatchCalc["batch"];
  fifo: ReturnType<typeof runFifo>;
  today: string;
}) {
  const drum = stage.stage === "tanning" ? batch.tanning_drum : stage.stage === "myrobing" ? batch.myrobing_drum : stage.stage === "oiling" ? batch.oiling_drum : "";
  const line = (w = "80px") => <span className="inline-block border-b border-slate-800 align-bottom" style={{ width: w }}>&nbsp;</span>;
  const isFuture = !!stage.date && stage.date > today;

  const header: ReactNode = (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-0.5 px-1.5 py-1 bg-slate-100 border-x border-t border-slate-500 text-[11px]">
      <span className="font-bold">{stage.label}:</span>
      <span>{stage.container}</span>
      <span><b>Date:</b> {stage.date ? fmtDate(stage.date) : "____________"}</span>
      {TANNING_DRUM_STAGES.has(stage.stage) && <span><b>Drum No.:</b> {drum ? <b>{drum}</b> : line("60px")}</span>}
      <span><b>pH →</b> {stage.ph ? <b>{stage.ph}</b> : line("60px")}</span>
    </div>
  );

  return (
    <div className="mb-2 break-inside-avoid">
      {header}
      <table className="w-full text-[10px] border-collapse reg-print [&_th]:border [&_th]:border-slate-500 [&_td]:border [&_td]:border-slate-500 [&_th]:px-1 [&_th]:py-0.5 [&_th]:bg-slate-50 [&_th]:text-left [&_td]:px-1 [&_td]:py-0.5">
        <thead>
          <tr>
            <th className="w-6">#</th>
            <th>Operation &amp; product name</th>
            <th>Pit / Paddle / Drum</th>
            <th className="text-right">Chemical %</th>
            <th className="text-right">Weight in Kgs</th>
            <th>Chemical Supplier Code</th>
            <th>Chemical Batch No</th>
            <th className="text-right">Time in Min</th>
            <th>pH Value</th>
          </tr>
        </thead>
        <tbody>
          {stage.rows.map((r, ri) => {
            const demandKey = `${batchId}|${stage.stage}|${ri}`;
            const allocs = fifo.allocationsByDemand.get(demandKey);
            const hasQty = r.qty > 0 && r.pct_label !== "";
            let batchCell: ReactNode;
            if (!r.tracked) batchCell = line("100%");
            else if (!hasQty) batchCell = "";
            else if (allocs && allocs.length) batchCell = <span className="font-semibold">{allocationLabel(allocs)}</span>;
            else if (isFuture) batchCell = line("100%");
            else batchCell = <span className="font-bold text-red-700">No stock</span>;
            const supplier = allocs && allocs.length ? allocationSupplier(allocs) : r.usual_supplier_code || "";
            const name = r.line.chemical_id || (r.line.line_note ?? "");
            return (
              <tr key={r.line.id}>
                <td className="text-center">{ri + 1}</td>
                <td className="font-medium">
                  {name}
                  {r.line.line_note && r.line.chemical_id ? <span className="text-slate-600"> — {r.line.line_note}</span> : null}
                </td>
                <td>{r.line.container}</td>
                <td className="text-right tabular-nums">{r.pct_label !== "" ? `${r.pct_label}%` : ""}</td>
                <td className="text-right tabular-nums font-semibold">{hasQty ? fmtChem(r.qty) : ""}</td>
                <td>{supplier}</td>
                <td>{batchCell}</td>
                <td className="text-right tabular-nums">{r.time_label}</td>
                <td>{line("100%")}</td>
              </tr>
            );
          })}
          {stage.rows.length === 0 && (
            <tr><td colSpan={9} className="text-center text-slate-500 py-1">No recipe lines for this stage.</td></tr>
          )}
        </tbody>
      </table>
      <div className={cx("text-right text-[10px] pr-1 pt-0.5")}>Stage total (excl. water): <b>{fmtChem(stage.total_chemical)} kg</b></div>
    </div>
  );
}
