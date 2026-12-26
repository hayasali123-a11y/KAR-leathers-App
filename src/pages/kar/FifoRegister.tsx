import { useMemo, useState } from "react";
import { useStore } from "@/lib/kar/store";
import { tally, fifoBase } from "@/lib/kar/derive";
import { runFifo } from "@/lib/kar/fifo";
import { fmtDate, todayISO } from "@/lib/kar/dates";
import { num, fmtNum, fmtChem, downloadCsv } from "@/lib/kar/db";
import { useDateKeys, useExportKey } from "@/lib/kar/shortcuts";
import { Badge, Btn, Card, Empty, Field, PageHead, PrintButton, RegTable, YDate, YSelect, cx } from "@/components/kar/ui";
import type { Chemical } from "@/lib/kar/types";
import { Download } from "lucide-react";

export default function FifoRegister() {
  const { rows } = useStore();
  const [asOf, setAsOf] = useState(todayISO());
  const [chem, setChem] = useState("");
  useDateKeys(asOf, setAsOf);
  const data = useMemo(() => tally(rows), [rows]);
  const fifo = useMemo(() => runFifo({ ...fifoBase(rows, data), asOf }), [rows, data, asOf]);
  const chemicals = data.chemicals as Chemical[];

  const rowsOut = useMemo(() => {
    const out: any[] = [];
    for (const c of chemicals) {
      if (chem && c.id !== chem) continue;
      const list = fifo.batchesByChem.get(c.id) ?? [];
      const sh = fifo.shortages.get(c.id);
      for (const b of list) {
        out.push({ c, b, sh });
      }
    }
    return out;
  }, [chemicals, fifo, chem]);

  const exportCsv = () =>
    downloadCsv(
      `fifo-batch-register-${asOf}`,
      rowsOut.map(({ c, b, sh }) => ({
        chemical: c.name, type: b.type === "opening" ? "Opening" : "Receipt", batch_no_as_typed: b.label, receipt_date: fmtDate(b.receipt_date === "0000-01-01" ? "" : b.receipt_date),
        supplier: b.supplier_name, supplier_code: b.supplier_code, qty_kg: b.qty, kg_per_bag: b.kg_per_bag ?? "", bags: b.bags ?? "",
        first_used_on: fmtDate(b.first_used_on), empty_on: fmtDate(b.empty_on), used_by_as_of: fmtChem(b.used), balance_kg: fmtChem(b.balance),
        bags_left: b.bags_left ?? "", bag_in_use: b.bag_in_use, status: b.status, not_taken_no_stock_kg: sh?.kg_not_taken ?? "",
      })),
    );

  useExportKey(exportCsv);

  const anyRows = rowsOut.length > 0;
  return (
    <div>
      <PageHead
        title="FIFO Chemical Batch Register"
        sub="Every stock batch (opening stock + each receipt) in FIFO order, with the day it started and the day it finished. Batches are used oldest first; a batch starts on the day the earlier stock is finished. A chemical is only used from stock that has arrived. ←/→ day, T today, E CSV, P print."
      >
        <Field label="Balance as of date"><YDate type="date" value={asOf} onChange={(e) => setAsOf(e.target.value || todayISO())} className="w-[150px]" /></Field>
        <PrintButton />
        <Btn variant="outline" onClick={exportCsv}><Download size={15} /> CSV</Btn>
      </PageHead>

      <Card className="mb-3 no-print">
        <Field label="Chemical" className="max-w-xs">
          <YSelect value={chem} onChange={(e) => setChem(e.target.value)} placeholder="All chemicals" options={chemicals.map((c) => ({ value: c.id, label: c.name }))} />
        </Field>
      </Card>

      <Card title={`FIFO batch register as of ${fmtDate(asOf)}`} className="print-area">
        <div className="hidden print:block mb-2 font-bold">K.A.R. Leathers (P) Ltd., Dindigul — FIFO Chemical Batch Register — balance as of {fmtDate(asOf)}</div>
        {!anyRows ? (
          <Empty>No opening stock or receipts yet. Add purchases in Chemical Receipts (and first-month stock in Stock Ledger → Opening stock).</Empty>
        ) : (
          <RegTable className="print-landscape">
            <thead>
              <tr>
                <th>Chemical</th><th>Batch no. (as typed)</th><th>Type</th><th>Receipt date</th><th>Supplier</th><th>Code</th>
                <th className="text-right">Qty kg</th><th className="text-right">Kg/bag</th><th className="text-right">Bags</th>
                <th>First used on</th><th>Empty on</th><th className="text-right">Used to as-of kg</th><th className="text-right">Balance kg</th>
                <th className="text-right">Bags left</th><th>Bag in use</th><th>Status</th><th>Not taken – no stock</th>
              </tr>
            </thead>
            <tbody>
              {rowsOut.map(({ c, b, sh }) => (
                <tr key={`${c.id}|${b.key}`} className={cx(b.status === "Finished" ? "text-slate-500" : b.status === "In use" ? "bg-emerald-50/40" : "")}>
                  <td className="font-medium whitespace-nowrap">{c.name}</td>
                  <td className="font-mono text-[11px] font-semibold">{b.label}</td>
                  <td>{b.type === "opening" ? "Opening" : "Receipt"}</td>
                  <td className="whitespace-nowrap">{b.receipt_date === "0000-01-01" ? "—" : fmtDate(b.receipt_date)}</td>
                  <td>{b.supplier_name}</td>
                  <td>{b.supplier_code}</td>
                  <td className="text-right tabular-nums">{fmtChem(b.qty)}</td>
                  <td className="text-right tabular-nums">{b.kg_per_bag ? fmtChem(b.kg_per_bag) : ""}</td>
                  <td className="text-right tabular-nums">{b.bags ?? ""}</td>
                  <td className="whitespace-nowrap">{b.first_used_on ? fmtDate(b.first_used_on) : ""}</td>
                  <td className="whitespace-nowrap">{b.empty_on ? fmtDate(b.empty_on) : ""}</td>
                  <td className="text-right tabular-nums">{fmtChem(b.used)}</td>
                  <td className="text-right tabular-nums font-semibold">{fmtChem(b.balance)}</td>
                  <td className="text-right tabular-nums">{b.bags_left ?? ""}</td>
                  <td className="whitespace-nowrap">{b.bag_in_use}</td>
                  <td>
                    <Badge tone={b.status === "Finished" ? "slate" : b.status === "In use" ? "green" : b.status === "Not yet received" ? "blue" : "amber"}>{b.status}</Badge>
                  </td>
                  <td className="text-[11px]">
                    {sh && b === (fifo.batchesByChem.get(c.id) ?? [])[0] ? (
                      <span className="text-red-700 font-semibold">{fmtChem(sh.kg_not_taken)} kg not taken ({fmtDate(sh.first_day)} – {fmtDate(sh.last_day)})</span>
                    ) : null}
                  </td>
                </tr>
              ))}
            </tbody>
          </RegTable>
        )}
        <p className="text-[11px] text-slate-500 mt-2">
          Status: "Not yet received" means the receipt date is after the as-of date; "Not started" means arrived but not yet used; "In use" means partly used; "Finished" means fully used. When one day's need ends a batch, the rest comes from the next batch (the process sheet shows "old &gt; new").
        </p>
      </Card>
    </div>
  );
}
