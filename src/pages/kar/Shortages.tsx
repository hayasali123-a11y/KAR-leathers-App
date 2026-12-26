import { useMemo, useState } from "react";
import { useStore } from "@/lib/kar/store";
import { tally, fifoBase } from "@/lib/kar/derive";
import { runFifo } from "@/lib/kar/fifo";
import { fmtDate, todayISO } from "@/lib/kar/dates";
import { fmtChem, downloadCsv } from "@/lib/kar/db";
import { useDateKeys, useExportKey } from "@/lib/kar/shortcuts";
import { Btn, Card, Empty, Field, PageHead, PrintButton, RegTable, YDate } from "@/components/kar/ui";
import { Download } from "lucide-react";

export default function Shortages() {
  const { rows } = useStore();
  const [asOf, setAsOf] = useState(todayISO());
  useDateKeys(asOf, setAsOf);
  const data = useMemo(() => tally(rows), [rows]);
  const fifo = useMemo(() => runFifo({ ...fifoBase(rows, data), asOf }), [rows, data, asOf]);
  const shortages = useMemo(() => [...fifo.shortages.values()].sort((a, b) => a.first_day.localeCompare(b.first_day)), [fifo]);
  const chemName = (id: string) => data.chemicals.find((c) => c.id === id)?.name ?? id;

  const exportCsv = () =>
    downloadCsv(
      `stock-shortage-${asOf}`,
      shortages.flatMap((s) =>
        s.events.map((e) => ({
          chemical: chemName(s.chemical_id), kg_not_taken: e.kg, date: fmtDate(e.date), batch_no: e.batch_no, stage: e.stage_label, kind: e.kind === "batch" ? "Batch" : "Manual issue",
          total_kg_not_taken: s.kg_not_taken, days_not_taken: s.days.length, first_day: fmtDate(s.first_day), last_day: fmtDate(s.last_day),
          stock_again_from: s.stock_again_from ? fmtDate(s.stock_again_from) : "No further receipt", remark: s.remark,
        })),
      ),
    );

  useExportKey(exportCsv);

  return (
    <div>
      <PageHead
        title="Stock Shortage"
        sub='"No stock" happens when a batch needs a chemical and the stock that has actually arrived is less than the need. The quantity is NOT taken, the process sheet shows "No stock", and it is listed here. ←/→ day, T today, E CSV, P print.'
      >
        <Field label="As of date"><YDate type="date" value={asOf} onChange={(e) => setAsOf(e.target.value || todayISO())} className="w-[150px]" /></Field>
        <PrintButton />
        <Btn variant="outline" onClick={exportCsv}><Download size={15} /> CSV</Btn>
      </PageHead>

      <Card title={`Shortages up to ${fmtDate(asOf)} (${shortages.length} chemical(s))`} className="print-area">
        <div className="hidden print:block mb-2 font-bold">K.A.R. Leathers (P) Ltd., Dindigul — Stock Shortage as of {fmtDate(asOf)}</div>
        {shortages.length === 0 ? (
          <Empty>No stock shortage up to {fmtDate(asOf)}.</Empty>
        ) : (
          <div className="space-y-4">
            <RegTable>
              <thead>
                <tr><th>Chemical</th><th className="text-right">Kg not taken</th><th className="text-right">Days not taken</th><th>First day</th><th>Last day</th><th>Stock again from</th><th>Remark</th></tr>
              </thead>
              <tbody>
                {shortages.map((s) => (
                  <tr key={s.chemical_id}>
                    <td className="font-semibold">{chemName(s.chemical_id)}</td>
                    <td className="text-right tabular-nums font-bold text-red-700">{fmtChem(s.kg_not_taken)}</td>
                    <td className="text-right tabular-nums">{s.days.length}</td>
                    <td>{fmtDate(s.first_day)}</td>
                    <td>{fmtDate(s.last_day)}</td>
                    <td>{s.stock_again_from ? fmtDate(s.stock_again_from) : "No further receipt"}</td>
                    <td>{s.remark}</td>
                  </tr>
                ))}
              </tbody>
            </RegTable>

            {shortages.map((s) => (
              <div key={s.chemical_id}>
                <div className="font-semibold text-xs mb-1">{chemName(s.chemical_id)} — days not taken</div>
                <RegTable>
                  <thead><tr><th>Date</th><th>Batch no.</th><th>Stage / reason</th><th>Type</th><th className="text-right">Kg not taken</th></tr></thead>
                  <tbody>
                    {s.events.map((e, i) => (
                      <tr key={i}>
                        <td>{fmtDate(e.date)}</td><td>{e.batch_no}</td><td>{e.stage_label}</td><td>{e.kind === "batch" ? "Batch need" : "Manual issue"}</td>
                        <td className="text-right tabular-nums">{fmtChem(e.kg)}</td>
                      </tr>
                    ))}
                  </tbody>
                </RegTable>
              </div>
            ))}
          </div>
        )}
        <p className="text-[11px] text-slate-500 mt-2">A later receipt never fills an earlier day: the next batch starts from its own receipt date. Process sheets show the supplier code of the batch actually used, or the usual supplier code when nothing was taken.</p>
      </Card>
    </div>
  );
}
