import { useMemo, useState } from "react";
import { useStore } from "@/lib/kar/store";
import { tally, fifoBase, monthOfDate } from "@/lib/kar/derive";
import { runFifo, buildStockLedger } from "@/lib/kar/fifo";
import { fmtDate, monthOf, monthLabel, todayISO, daysInMonth, monthStart, monthEnd } from "@/lib/kar/dates";
import { fmtKg, fmtChem } from "@/lib/kar/db";
import { roundKg } from "@/lib/kar/codes";
import { useDateKeys } from "@/lib/kar/shortcuts";
import { Badge, Btn, Card, Empty, PageHead, PrintButton, RegTable, Stat, YInput, Field, cx } from "@/components/kar/ui";

export default function Dashboard() {
  const { rows } = useStore();
  const [date, setDate] = useState(todayISO());
  useDateKeys(date, setDate);

  const data = useMemo(() => tally(rows), [rows]);
  const asOf = date || todayISO();
  const month = monthOf(asOf);
  const fifo = useMemo(() => runFifo({ ...fifoBase(rows, data), asOf }), [rows, data, asOf]);
  const ledger = useMemo(
    () => buildStockLedger(month, data.chemicals, (rows.opening_stock ?? []) as any[], (rows.receipts ?? []) as any[], (rows.manual_issues ?? []) as any[], data.demands, asOf),
    [month, data, rows, asOf],
  );

  const soakedToday = data.calcs.filter((c) => c.batch.date === asOf);
  const activeToday = data.calcs.filter((c) => Object.values(c.dates).includes(asOf));
  const sum = (list: typeof soakedToday, f: (c: (typeof soakedToday)[number]) => number) => list.reduce((a, c) => a + f(c), 0);

  const usageToday = data.chemicals
    .map((c) => {
      let kg = 0;
      for (const d of data.demands) if (d.chemical_id === c.id && d.date === asOf) kg += fifo.takenByDemand.get(d.key) ?? 0;
      for (const m of rows.manual_issues ?? []) if (m.chemical_id === c.id && m.date === asOf) kg += fifo.takenByManual.get(m.id) ?? 0;
      return { name: c.name, kg: roundKg(kg) };
    })
    .filter((u) => u.kg > 0);

  const lowStock = ledger.filter((l) => l.status !== "OK");
  const shortages = [...fifo.shortages.values()].filter((s) => s.first_day <= asOf);
  const chemName = (id: string) => data.chemicals.find((c) => c.id === id)?.name ?? id;

  return (
    <div>
      <PageHead title="Dashboard" sub="Position for the selected date. Batches are counted by their soaking date; usage and shortages follow the FIFO stock limit. ←/→ change the date, T = today, P = print.">
        <Field label="Date">
          <YInput type="date" value={date} onChange={(e) => setDate(e.target.value || todayISO())} className="w-[150px]" />
        </Field>
        <PrintButton />
      </PageHead>

      <div className="space-y-5 print-area">
        <div className="print-only mb-2">
          <h2 className="font-bold text-base">K.A.R. Leathers (P) Ltd., Dindigul — Daily Dashboard</h2>
          <div className="text-xs">Date: {fmtDate(asOf)} · Month: {monthLabel(month)}</div>
        </div>

        <div className="grid grid-cols-2 gap-3 md:grid-cols-4 md:gap-4">
          <Stat label="Batches soaked on date" value={soakedToday.length} />
          <Stat label="Pieces (soaked on date)" value={sum(soakedToday, (c) => c.total_pieces).toLocaleString("en-IN")} />
          <Stat label="Soaking Wt kg (soaked on date)" value={fmtKg(sum(soakedToday, (c) => c.soaking_wt))} />
          <Stat label="Flesh Wt kg (soaked on date)" value={fmtKg(sum(soakedToday, (c) => c.flesh_wt))} />
        </div>
        <div className="rounded-2xl border border-[#e8e2d6] bg-white/80 px-4 py-3 text-[12px] text-slate-600 shadow-[0_1px_2px_rgba(20,35,29,0.03)]">
          Batches with any operation on {fmtDate(asOf)}: <b className="text-slate-800">{activeToday.length}</b> ({activeToday.map((c) => c.batch.batch_no).join(", ") || "none"})
        </div>

        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          <Card title={`Chemical usage on ${fmtDate(asOf)}`} sub="Recipe quantities actually taken from arrived stock">
            {usageToday.length === 0 ? (
              <Empty>No chemical was issued to batches on this date.</Empty>
            ) : (
              <RegTable>
                <thead>
                  <tr><th>Chemical</th><th className="text-right">Used kg</th></tr>
                </thead>
                <tbody>
                  {usageToday.map((u) => (
                    <tr key={u.name}><td>{u.name}</td><td className="text-right tabular-nums">{fmtChem(u.kg)}</td></tr>
                  ))}
                  <tr className="font-bold bg-slate-50"><td>Total</td><td className="text-right tabular-nums">{fmtChem(usageToday.reduce((a, u) => a + u.kg, 0))}</td></tr>
                </tbody>
              </RegTable>
            )}
          </Card>

          <Card title="Low stock list" sub={`As of ${fmtDate(asOf)} · ${monthLabel(month)} ledger`}>
            {lowStock.length === 0 ? (
              <Empty>No chemical is at or below its minimum level.</Empty>
            ) : (
              <RegTable>
                <thead>
                  <tr><th>Chemical</th><th className="text-right">Closing kg</th><th className="text-right">Min kg</th><th>Status</th></tr>
                </thead>
                <tbody>
                  {lowStock.map((l) => (
                    <tr key={l.chemical_id}>
                      <td>{l.name}</td>
                      <td className="text-right tabular-nums">{fmtChem(l.closing)}</td>
                      <td className="text-right tabular-nums">{fmtChem(l.min_level)}</td>
                      <td><Badge tone={l.status === "NEGATIVE" ? "red" : "amber"}>{l.status}</Badge></td>
                    </tr>
                  ))}
                </tbody>
              </RegTable>
            )}
          </Card>
        </div>

        <Card title="Stock shortages (up to this date)" sub='"No stock" happens when a batch needs a chemical before the next receipt has arrived. The quantity is not taken.'>
          {shortages.length === 0 ? (
            <Empty>No stock shortage up to {fmtDate(asOf)}.</Empty>
          ) : (
            <RegTable>
              <thead>
                <tr><th>Chemical</th><th className="text-right">Kg not taken</th><th>First day</th><th>Last day</th><th>Stock again from</th><th>Remark</th></tr>
              </thead>
              <tbody>
                {shortages.map((s) => (
                  <tr key={s.chemical_id}>
                    <td className="font-medium">{chemName(s.chemical_id)}</td>
                    <td className="text-right tabular-nums">{fmtKg(s.kg_not_taken)}</td>
                    <td>{fmtDate(s.first_day)}</td>
                    <td>{fmtDate(s.last_day)}</td>
                    <td>{s.stock_again_from ? fmtDate(s.stock_again_from) : "No further receipt"}</td>
                    <td>{s.remark}</td>
                  </tr>
                ))}
              </tbody>
            </RegTable>
          )}
        </Card>

        <div className={cx("text-[11px] text-slate-500 no-print")}>
          Ledger month: {monthLabel(month)} ({fmtDate(monthStart(month))} to {fmtDate(monthEnd(month))}, {daysInMonth(month)} days)
        </div>
      </div>
    </div>
  );
}
