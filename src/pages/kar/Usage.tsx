import { useMemo, useState } from "react";
import { useStore } from "@/lib/kar/store";
import { tally, fifoBase } from "@/lib/kar/derive";
import { usageSummary } from "@/lib/kar/fifo";
import { fmtDate, monthLabel, todayISO } from "@/lib/kar/dates";
import { fmtChem, downloadCsv } from "@/lib/kar/db";
import { kgDpText } from "@/lib/kar/codes";
import { useDateKeys, useExportKey } from "@/lib/kar/shortcuts";
import { Btn, Card, Empty, Field, PageHead, PrintButton, RegTable, YDate, useMonth } from "@/components/kar/ui";
import { Download } from "lucide-react";

export default function Usage() {
  const { rows } = useStore();
  const [month, setMonth] = useMonth();
  const [date, setDate] = useState(todayISO());
  useDateKeys(date, setDate);
  const data = useMemo(() => tally(rows), [rows]);
  const base = fifoBase(rows, data);
  const asOf = todayISO();
  const summary = useMemo(
    () => usageSummary(date, month, data.chemicals, base.openingStock, base.receipts, base.manualIssues, base.demands, asOf),
    [date, month, data.chemicals, base, asOf],
  );
  const shown = summary.filter((s) => s.used_on_date > 0 || s.used_in_month > 0 || s.used_before_month > 0);
  const totals = shown.reduce((a, s) => ({ d: a.d + s.used_on_date, m: a.m + s.used_in_month, b: a.b + s.used_before_month }), { d: 0, m: 0, b: 0 });

  const exportCsv = () =>
    downloadCsv(
      `chemical-usage-${month}`,
      summary.map((s) => ({
        chemical: s.name, used_on_date: s.used_on_date, date: fmtDate(date), used_in_period: s.used_in_month, period: monthLabel(month),
        used_before_this_month: s.used_before_month, ledger_chemical: data.chemicals.some((c) => c.id === s.chemical_id) ? "Yes" : "No",
      })),
    );

  useExportKey(exportCsv);

  return (
    <div>
      <PageHead
        title="Chemical Usage Summary"
        sub="Recipe quantity actually taken from arrived stock, mapped to the ledger chemicals. Used before this month = all earlier months. Calculated recipe qty is not the same as actual physical consumption. ←/→ day, T today, E CSV, P print."
        month={month}
        onMonth={setMonth}
      >
        <Field label="Usage date"><YDate type="date" value={date} onChange={(e) => setDate(e.target.value || todayISO())} className="w-[150px]" /></Field>
        <PrintButton />
        <Btn variant="outline" onClick={exportCsv}><Download size={15} /> CSV</Btn>
      </PageHead>

      <Card title={`Usage Summary — ${monthLabel(month)}`} sub={`Used on ${fmtDate(date)} · period ${monthLabel(month)} · before ${monthLabel(month)}`} className="print-area">
        <div className="hidden print:block mb-2 font-bold">K.A.R. Leathers (P) Ltd., Dindigul — Chemical Usage Summary — {monthLabel(month)} — date {fmtDate(date)}</div>
        {shown.length === 0 ? (
          <Empty>No chemical usage recorded for this date or month.</Empty>
        ) : (
          <RegTable>
            <thead>
              <tr><th>#</th><th>Chemical (ledger)</th><th className="text-right">Used on {fmtDate(date)} (kg)</th><th className="text-right">Used in {monthLabel(month)} (kg)</th><th className="text-right">Used before this month (kg)</th><th className="text-right">Before + this month (kg)</th></tr>
            </thead>
            <tbody>
              {shown.map((s, i) => (
                <tr key={s.chemical_id}>
                  <td>{i + 1}</td>
                  <td className="font-medium">{s.name}</td>
                  <td className="text-right tabular-nums">{s.used_on_date ? fmtChem(s.used_on_date) : ""}</td>
                  <td className="text-right tabular-nums">{s.used_in_month ? fmtChem(s.used_in_month) : ""}</td>
                  <td className="text-right tabular-nums">{s.used_before_month ? fmtChem(s.used_before_month) : ""}</td>
                  <td className="text-right tabular-nums font-semibold">{fmtChem(s.used_before_month + s.used_in_month)}</td>
                </tr>
              ))}
              <tr className="bg-slate-50 font-bold">
                <td colSpan={2}>Total (excluding water — water is not a stock chemical)</td>
                <td className="text-right tabular-nums">{fmtChem(totals.d)}</td>
                <td className="text-right tabular-nums">{fmtChem(totals.m)}</td>
                <td className="text-right tabular-nums">{fmtChem(totals.b)}</td>
                <td className="text-right tabular-nums">{fmtChem(totals.b + totals.m)}</td>
              </tr>
            </tbody>
          </RegTable>
        )}
        <p className="text-[11px] text-slate-500 mt-2">
          Quantities are the recipe weights (rounded to {kgDpText()}, half up) taken from stock by batches on their operation dates. "Used on date" counts only usage up to today. Chemicals in the Recipe master that were not in the supplied ledger list: only Orgtan-BLSK (in Myrobing) — it is tracked as a ledger chemical; Water is excluded.
        </p>
      </Card>
    </div>
  );
}
