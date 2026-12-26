import { useMemo, useState } from "react";
import { useStore } from "@/lib/kar/store";
import { tally } from "@/lib/kar/derive";
import { fmtDate, todayISO, weekdayName } from "@/lib/kar/dates";
import { fmtNum, downloadCsv } from "@/lib/kar/db";
import { useDateKeys, useExportKey, useTabKeys } from "@/lib/kar/shortcuts";
import { Badge, Btn, Card, Empty, Field, PageHead, PrintButton, RegTable, Tabs, YDate, YInput, Calc } from "@/components/kar/ui";
import type { BatchCalc } from "@/lib/kar/recipe";
import { Download } from "lucide-react";

const SHORT_OPS: { key: string; label: string }[] = [
  { key: "pasting_date", label: "Paste" },
  { key: "liming_date", label: "Lime" },
  { key: "reliming_date", label: "Re-Lime" },
  { key: "deliming_date", label: "De-Lime" },
  { key: "washing_date", label: "Wash" },
  { key: "pickling_date", label: "Pickle" },
  { key: "tanning_date", label: "Tan" },
  { key: "myrobing_date", label: "Myrobe" },
  { key: "oiling_date", label: "Oil" },
];

function opsLine(c: BatchCalc): string {
  const d = c.dates as unknown as Record<string, string>;
  return [`Soak ${fmtDate(c.batch.date)}`, ...SHORT_OPS.map((o) => `${o.label} ${fmtDate(d[o.key])}`)].join("; ");
}

function opsOn(c: BatchCalc, date: string): string[] {
  const d = c.dates as unknown as Record<string, string>;
  const out: string[] = [];
  if (c.batch.date === date) out.push("Soak");
  for (const o of SHORT_OPS) if (d[o.key] === date) out.push(o.label);
  return out;
}

function gradePieces(c: BatchCalc): string {
  const m = new Map<string, number>();
  for (const l of c.lots) m.set(l.bl.grade, (m.get(l.bl.grade) ?? 0) + (Number(l.bl.pieces) || 0));
  return [...m.entries()].map(([g, p]) => `${g}: ${p}`).join(", ");
}

export default function DayReport() {
  const { rows } = useStore();
  const data = useMemo(() => tally(rows), [rows]);
  const [tab, setTab] = useState("day");
  const [soakDate, setSoakDate] = useState(todayISO());
  const [opDate, setOpDate] = useState(todayISO());

  const dayList = useMemo(() => data.calcs.filter((c) => c.batch.date === soakDate), [data.calcs, soakDate]);
  const opDayList = useMemo(() => data.calcs.filter((c) => Object.values(c.dates).includes(opDate)), [data.calcs, opDate]);
  useTabKeys(["day", "ops"], setTab);
  useDateKeys(tab === "day" ? soakDate : opDate, (d) => (tab === "day" ? setSoakDate(d) : setOpDate(d)));
  const [showingBatchId, setShowingBatchId] = useState<string | null>(null);
  const shown = dayList.find((c) => c.batch.id === showingBatchId) ?? dayList[0] ?? null;

  const totals = (list: BatchCalc[]) => ({
    pieces: list.reduce((a, c) => a + c.total_pieces, 0),
    soaking: list.reduce((a, c) => a + c.soaking_wt, 0),
    flesh: list.reduce((a, c) => a + c.flesh_wt, 0),
  });
  const t = totals(dayList);

  const exportDayCsv = () =>
    downloadCsv(
      `day-report-${soakDate}`,
      dayList.map((c) => ({
        batch_no: c.batch.batch_no, lot_1: c.lots[0]?.bl.lot_key ?? "", pieces_1: c.lots[0]?.bl.pieces ?? "",
        lot_2: c.lots[1]?.bl.lot_key ?? "", pieces_2: c.lots[1]?.bl.pieces ?? "", lot_3: c.lots[2]?.bl.lot_key ?? "", pieces_3: c.lots[2]?.bl.pieces ?? "",
        grades: c.gradesLabel, total_pieces: c.total_pieces, soaking_wt_kg: fmtNum(c.soaking_wt, 2), flesh_wt_kg: fmtNum(c.flesh_wt, 2),
        flesh_pct: fmtNum(c.flesh_pct, 2), operations: opsLine(c),
      })),
    );

  useExportKey(exportDayCsv);

  return (
    <div>
      <PageHead title="Day Report & Part 2 Day Sheet" sub="Day Report: pick a soaking date to list every batch of that day on one printable A4 page. Part 2 Day Sheet: pick any operation date to list the batches worked on that day. Keys: 1/2 tabs, ←/→ day, T today, E CSV, P print.">
      </PageHead>
      <div className="no-print">
        <Tabs tabs={[{ key: "day", label: "Day Report (soaking date)" }, { key: "ops", label: "Part 2 Day Sheet (operation date)" }]} value={tab} onChange={setTab} />
      </div>

      {tab === "day" && (
        <>
          <div className="no-print flex flex-wrap items-end gap-3 mb-3">
            <Field label="Soaking date">
              <YDate type="date" value={soakDate} onChange={(e) => { setSoakDate(e.target.value); setShowingBatchId(null); }} className="w-[160px]" />
            </Field>
            <div className="text-xs text-slate-600 pb-2">{soakDate ? `${fmtDate(soakDate)} (${weekdayName(soakDate)})` : ""} · Batches soaked: <b>{dayList.length}</b></div>
            <PrintButton />
            <Btn variant="outline" onClick={exportDayCsv}><Download size={15} /> CSV</Btn>
          </div>

          <div className="print-area a4-page print-landscape border border-slate-300 rounded-md bg-white p-3 md:p-4">
            <div className="text-center mb-2">
              <div className="font-bold text-sm md:text-base">K.A.R. LEATHERS (P) LTD., DINDIGUL</div>
              <div className="font-bold text-xs md:text-sm">DAY REPORT — batches soaked on {fmtDate(soakDate)} ({weekdayName(soakDate)})</div>
              <div className="text-[11px] text-slate-600">Every physical batch whose lots were soaked on this date. Soaking weight comes from the Soaking Log; flesh weight from Batch Entry.</div>
            </div>
            {dayList.length === 0 ? (
              <Empty>No batches were soaked on {fmtDate(soakDate)}.</Empty>
            ) : (
              <>
                <table className="w-full text-[11px] border-collapse reg-print [&_th]:border [&_th]:border-slate-400 [&_td]:border [&_td]:border-slate-400 [&_th]:px-1 [&_th]:py-1 [&_th]:bg-slate-100 [&_td]:px-1 [&_td]:py-1">
                  <thead>
                    <tr>
                      <th>#</th><th>Batch No</th><th>Lot No 1</th><th className="text-right">Pieces 1</th><th>Lot No 2</th><th className="text-right">Pieces 2</th>
                      <th>Lot No 3</th><th className="text-right">Pieces 3</th><th>Grade(s)</th><th className="text-right">Total pieces</th><th className="text-right">Soaking Wt (kg)</th>
                      <th className="text-right">Flesh Wt (kg)</th><th className="text-right">Flesh %</th><th>Operations &amp; dates</th><th>Remarks / Sign</th>
                    </tr>
                  </thead>
                  <tbody>
                    {dayList.map((c, i) => (
                      <tr key={c.batch.id}>
                        <td className="text-center">{i + 1}</td>
                        <td className="font-bold whitespace-nowrap">{c.batch.batch_no}</td>
                        <td className="font-mono text-[10px]">{c.lots[0]?.bl.lot_key ?? ""}</td>
                        <td className="text-right tabular-nums">{c.lots[0]?.bl.pieces ?? ""}</td>
                        <td className="font-mono text-[10px]">{c.lots[1]?.bl.lot_key ?? ""}</td>
                        <td className="text-right tabular-nums">{c.lots[1]?.bl.pieces ?? ""}</td>
                        <td className="font-mono text-[10px]">{c.lots[2]?.bl.lot_key ?? ""}</td>
                        <td className="text-right tabular-nums">{c.lots[2]?.bl.pieces ?? ""}</td>
                        <td>{c.gradesLabel}</td>
                        <td className="text-right tabular-nums font-semibold">{c.total_pieces}</td>
                        <td className="text-right tabular-nums">{fmtNum(c.soaking_wt, 2)}</td>
                        <td className="text-right tabular-nums">{fmtNum(c.flesh_wt, 2)}</td>
                        <td className="text-right tabular-nums">{fmtNum(c.flesh_pct, 2)}%</td>
                        <td className="text-[10px] leading-snug">{opsLine(c)}</td>
                        <td className="w-16"></td>
                      </tr>
                    ))}
                    <tr className="font-bold bg-slate-100">
                      <td colSpan={9}>TOTAL — {dayList.length} batch(es)</td>
                      <td className="text-right tabular-nums">{t.pieces}</td>
                      <td className="text-right tabular-nums">{fmtNum(t.soaking, 2)}</td>
                      <td className="text-right tabular-nums">{fmtNum(t.flesh, 2)}</td>
                      <td className="text-right tabular-nums">{defaultFleshPct(t.soaking, t.flesh)}</td>
                      <td colSpan={2}></td>
                    </tr>
                  </tbody>
                </table>
                <div className="flex flex-wrap justify-between gap-4 text-[11px] mt-8">
                  <span>Prepared by: ____________________</span>
                  <span>Checked by: ____________________</span>
                  <span>Approved: ____________</span>
                </div>
              </>
            )}
          </div>

          <Card title="Process sheet shortcuts" className="mt-4 no-print" sub="Pick the batch of the day, then open its process sheet.">
            {dayList.length === 0 ? (
              <Empty>No batches for this date.</Empty>
            ) : (
              <div className="flex flex-wrap items-center gap-2">
                <YInput type="number" min={1} max={dayList.length} value={dayList.findIndex((c) => c.batch.id === shown?.batch.id) + 1 || 1} onChange={(e) => { const n = Math.min(dayList.length, Math.max(1, Number(e.target.value) || 1)); setShowingBatchId(dayList[n - 1]?.batch.id ?? null); }} className="w-20" />
                <span className="text-xs text-slate-600">of {dayList.length} on this date</span>
                <Badge tone="green">{shown?.batch.batch_no}</Badge>
                <a href={`/app/process-sheets`} className="text-xs font-semibold text-emerald-800 underline">Open Process Sheets</a>
                <span className="text-[11px] text-slate-500">(Process Sheets picks month → soaking date → batch of the day.)</span>
              </div>
            )}
          </Card>
        </>
      )}

      {tab === "ops" && (
        <>
          <div className="no-print flex flex-wrap items-end gap-3 mb-3">
            <Field label="Operation date">
              <YDate type="date" value={opDate} onChange={(e) => setOpDate(e.target.value)} className="w-[160px]" />
            </Field>
            <div className="text-xs text-slate-600 pb-2">{opDate ? `${fmtDate(opDate)} (${weekdayName(opDate)})` : ""} · Batches worked: <b>{opDayList.length}</b></div>
            <PrintButton />
          </div>

          <div className="print-area a4-page print-landscape border border-slate-300 rounded-md bg-white p-3 md:p-4">
            <div className="text-center mb-2">
              <div className="font-bold text-sm md:text-base">K.A.R. LEATHERS (P) LTD., DINDIGUL</div>
              <div className="font-bold text-xs md:text-sm">PART 2 DAY SHEET — batches with any operation on {fmtDate(opDate)} ({weekdayName(opDate)})</div>
            </div>
            {opDayList.length === 0 ? (
              <Empty>No batch has an operation on {fmtDate(opDate)}.</Empty>
            ) : (
              <table className="w-full text-[11px] border-collapse reg-print [&_th]:border [&_th]:border-slate-400 [&_td]:border [&_td]:border-slate-400 [&_th]:px-1 [&_th]:py-1 [&_th]:bg-slate-100 [&_td]:px-1 [&_td]:py-1">
                <thead>
                  <tr>
                    <th>#</th><th>Batch No</th><th>Soak date</th><th>Lot-keys &amp; pieces</th><th>Grade-wise pieces</th><th>Grade(s)</th>
                    <th className="text-right">Total pcs</th><th className="text-right">Soaking Wt (kg)</th><th className="text-right">Flesh Wt (kg)</th><th className="text-right">Flesh %</th>
                    <th>Operation(s) on this date</th><th>Drum(s)</th><th>Remarks / Sign</th>
                  </tr>
                </thead>
                <tbody>
                  {opDayList.map((c, i) => (
                    <tr key={c.batch.id}>
                      <td className="text-center">{i + 1}</td>
                      <td className="font-bold whitespace-nowrap">{c.batch.batch_no}</td>
                      <td className="whitespace-nowrap">{fmtDate(c.batch.date)}</td>
                      <td>{c.lots.map((l) => <div key={l.bl.id} className="whitespace-nowrap"><span className="font-mono text-[10px]">{l.bl.lot_key}</span> × {l.bl.pieces}</div>)}</td>
                      <td>{gradePieces(c)}</td>
                      <td>{c.gradesLabel}</td>
                      <td className="text-right tabular-nums font-semibold">{c.total_pieces}</td>
                      <td className="text-right tabular-nums">{fmtNum(c.soaking_wt, 2)}</td>
                      <td className="text-right tabular-nums">{fmtNum(c.flesh_wt, 2)}</td>
                      <td className="text-right tabular-nums">{fmtNum(c.flesh_pct, 2)}%</td>
                      <td className="font-semibold">{opsOn(c, opDate).join(", ")}</td>
                      <td>{[c.batch.tanning_drum && `T: ${c.batch.tanning_drum}`, c.batch.myrobing_drum && `M: ${c.batch.myrobing_drum}`, c.batch.oiling_drum && `O: ${c.batch.oiling_drum}`].filter(Boolean).join(", ")}</td>
                      <td className="w-16"></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
            <div className="flex flex-wrap justify-between gap-4 text-[11px] mt-8">
              <span>Prepared by: ____________________</span>
              <span>Checked by: ____________________</span>
            </div>
          </div>
        </>
      )}
    </div>
  );
}

function defaultFleshPct(soaking: number, flesh: number): string {
  return soaking > 0 ? `${fmtNum((flesh / soaking) * 100, 2)}%` : "";
}
