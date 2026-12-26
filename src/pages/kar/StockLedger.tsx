import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { kgDpText, roundKg } from "@/lib/kar/codes";
import { modalOpen, onHotkeys, useExportKey, useTabKeys } from "@/lib/kar/shortcuts";
import { useStore } from "@/lib/kar/store";
import { tally, fifoBase } from "@/lib/kar/derive";
import { runFifo, buildStockLedger, type ChemLedgerRow } from "@/lib/kar/fifo";
import { fmtDate, monthOf, monthDays, monthEnd, monthLabel, monthStart, todayISO } from "@/lib/kar/dates";
import { num, fmtNum, fmtChem, fmtRs, downloadCsv } from "@/lib/kar/db";
import { Badge, Btn, Card, Empty, Field, Modal, PageHead, PrintButton, RegTable, Tabs, YDate, YInput, YSelect, useMonth, cx } from "@/components/kar/ui";
import type { Chemical, OpeningStock, Supplier } from "@/lib/kar/types";
import { Download, Pencil } from "lucide-react";

const TAB_KEYS = ["ledger", "detail", "daily", "matrix"];

/** Format chemical kg with the selected rounding option. */
const kg = (n: number | null | undefined, _dp?: number) => fmtChem(n);

export default function StockLedger() {
  const { rows, upsert } = useStore();
  const [month, setMonth] = useMonth();
  const [tab, setTab] = useState("ledger");
  const [openingOpen, setOpeningOpen] = useState(false);

  // Keyboard shortcuts: 1–4 switch the ledger tabs; O = opening stock; E = CSV.
  useTabKeys(TAB_KEYS, setTab);
  useEffect(() => {
    return onHotkeys((e) => {
      if (e.altKey || e.shiftKey || modalOpen()) return;
      if (e.key.toLowerCase() === "o") {
        e.preventDefault();
        setOpeningOpen(true);
      }
    });
  }, []);
  const today = todayISO();

  const data = useMemo(() => tally(rows), [rows]);
  const base = useMemo(() => fifoBase(rows, data), [rows, data]);
  const fifo = useMemo(() => runFifo({ ...base, asOf: today }), [base, today]);
  const ledger = useMemo(() => buildStockLedger(month, data.chemicals, base.openingStock, base.receipts, base.manualIssues, base.demands, today), [month, data.chemicals, base, today]);

  const cut = monthEnd(month) < today ? monthEnd(month) : today;
  const days = monthDays(month).filter((d) => d <= cut && d >= monthStart(month));

  // per chemical per date maps
  const daily = useMemo(() => {
    const batch = new Map<string, Map<string, number>>();
    const manual = new Map<string, Map<string, number>>();
    const receipts = new Map<string, Map<string, number>>();
    const add = (m: Map<string, Map<string, number>>, chem: string, date: string, v: number) => {
      if (!m.has(chem)) m.set(chem, new Map());
      const dm = m.get(chem)!;
      dm.set(date, (dm.get(date) ?? 0) + v);
    };
    for (const d of data.demands) {
      const t = fifo.takenByDemand.get(d.key);
      if (t) add(batch, d.chemical_id, d.date, t);
    }
    for (const m of base.manualIssues) {
      const t = fifo.takenByManual.get(m.id);
      if (t) add(manual, m.chemical_id, m.date, t);
    }
    for (const r of base.receipts) add(receipts, r.chemical_id, r.date, num(r.qty_kg));
    return { batch, manual, receipts };
  }, [data.demands, fifo, base]);

  const monthChemicals = data.chemicals;
  const totals = ledger.reduce(
    (a, l) => ({ opening: a.opening + l.opening, opening_in_month: a.opening_in_month + l.opening_in_month, receipts: a.receipts + l.receipts, issued_batches: a.issued_batches + l.issued_batches, issued_manual: a.issued_manual + l.issued_manual, closing: a.closing + l.closing }),
    { opening: 0, opening_in_month: 0, receipts: 0, issued_batches: 0, issued_manual: 0, closing: 0 },
  );

  const exportLedgerCsv = () =>
    downloadCsv(
      `stock-ledger-${month}`,
      ledger.map((l) => ({
        chemical: l.name, opening: l.opening, opening_stock_in_month: l.opening_in_month, receipts: l.receipts, issued_batches: l.issued_batches,
        issued_manual: l.issued_manual, closing: l.closing, min_level: l.min_level, status: l.status,
        last_purchase_date: fmtDate(l.last_purchase_date), last_rate: l.last_rate ?? "", last_supplier: l.last_supplier,
      })),
    );
  useExportKey(exportLedgerCsv);

  return (
    <div>
      <PageHead title="Stock Ledger"         sub={`Pick a month. Opening = previous month closing automatically. Issued to batches is the recipe quantity actually taken from arrived stock on each operation date. First-month opening stock (stock on start date, batch no., kg per bag, supplier) is typed once per chemical. Chemical kg is rounded to ${kgDpText()} (half up) — change it in Tannery Masters → Batch numbering. Keys: 1–4 tabs, [ / ] month, E CSV, O opening stock.`} month={month} onMonth={setMonth}>
        <Btn variant="outline" onClick={() => setOpeningOpen(true)}><Pencil size={14} /> Opening stock</Btn>
        <PrintButton />
      </PageHead>

      <div className="no-print">
        <Tabs
          tabs={[
            { key: "ledger", label: "Stock Ledger (month)" },
            { key: "detail", label: "Ledger Detail (one chemical)" },
            { key: "daily", label: "Daily Stock Ledger" },
            { key: "matrix", label: "Daily Usage Matrix" },
          ]}
          value={tab}
          onChange={setTab}
        />
      </div>

      {tab === "ledger" && (
        <Card title={`Stock Ledger — ${monthLabel(month)}`} sub={`Closing as of ${fmtDate(cut)}${cut < monthEnd(month) ? " (month to date)" : ""}`} className="print-area" right={<Btn variant="outline" size="sm" className="no-print" onClick={exportLedgerCsv}><Download size={13} /> CSV</Btn>}>
          <div className="hidden print:block mb-2 font-bold">K.A.R. Leathers (P) Ltd., Dindigul — Stock Ledger — {monthLabel(month)}</div>
          {ledger.length === 0 ? (
            <Empty>No chemicals in the master.</Empty>
          ) : (
            <RegTable>
              <thead>
                <tr>
                  <th>Chemical</th><th className="text-right">Opening kg</th><th className="text-right">+ Opening stock in month</th><th className="text-right">+ Receipts kg</th>
                  <th className="text-right">− Issued to batches kg</th><th className="text-right">− Manual issues kg</th><th className="text-right">Closing kg</th>
                  <th className="text-right">Min level kg</th><th>Status</th><th>Last purchase</th><th className="text-right">Last rate</th><th>Last supplier</th>
                </tr>
              </thead>
              <tbody>
                {ledger.map((l) => (
                  <tr key={l.chemical_id} className={l.status === "NEGATIVE" ? "bg-red-50" : l.status === "LOW" ? "bg-amber-50/60" : ""}>
                    <td className="font-medium whitespace-nowrap">{l.name}</td>
                    <td className="text-right tabular-nums">{kg(l.opening)}</td>
                    <td className="text-right tabular-nums">{l.opening_in_month ? kg(l.opening_in_month) : ""}</td>
                    <td className="text-right tabular-nums">{l.receipts ? kg(l.receipts) : ""}</td>
                    <td className="text-right tabular-nums">{l.issued_batches ? kg(l.issued_batches) : ""}</td>
                    <td className="text-right tabular-nums">{l.issued_manual ? kg(l.issued_manual) : ""}</td>
                    <td className="text-right tabular-nums font-bold">{kg(l.closing)}</td>
                    <td className="text-right">
                      <MinLevelInput key={`${l.chemical_id}-${l.min_level}`} chemicalId={l.chemical_id} value={l.min_level} onSave={(v) => upsert("chemicals", { id: l.chemical_id, min_level: v })} />
                    </td>
                    <td><Badge tone={l.status === "OK" ? "green" : l.status === "LOW" ? "amber" : "red"}>{l.status}</Badge></td>
                    <td className="whitespace-nowrap">{l.last_purchase_date ? fmtDate(l.last_purchase_date) : "—"}</td>
                    <td className="text-right tabular-nums">{l.last_rate !== null ? fmtRs(l.last_rate) : ""}</td>
                    <td>{l.last_supplier || "—"}</td>
                  </tr>
                ))}
                <tr className="bg-slate-50 font-bold">
                  <td>Total</td>
                  <td className="text-right tabular-nums">{kg(totals.opening)}</td>
                  <td className="text-right tabular-nums">{kg(totals.opening_in_month)}</td>
                  <td className="text-right tabular-nums">{kg(totals.receipts)}</td>
                  <td className="text-right tabular-nums">{kg(totals.issued_batches)}</td>
                  <td className="text-right tabular-nums">{kg(totals.issued_manual)}</td>
                  <td className="text-right tabular-nums">{kg(totals.closing)}</td>
                  <td colSpan={5}></td>
                </tr>
              </tbody>
            </RegTable>
          )}
          <p className="text-[11px] text-slate-500 mt-2">Status: OK when closing is above the minimum level, LOW at or below it, NEGATIVE below zero. "− Issued to batches" follows FIFO with the stock limit: chemicals not yet arrived are never taken (see Stock Shortage).</p>
        </Card>
      )}

      {tab === "detail" && <LedgerDetail month={month} ledger={ledger} daily={daily} receipts={base.receipts} chemicals={monthChemicals} />}

      {tab === "daily" && (
        <Card title={`Daily Stock Ledger — ${monthLabel(month)}`} sub="One row per chemical per day with movement. Closing runs from the month opening." className="print-area">
          <DailyStockLedger month={month} days={days} ledger={ledger} daily={daily} />
        </Card>
      )}

      {tab === "matrix" && (
        <Card title={`Daily Usage Matrix — ${monthLabel(month)}`} sub="Recipe quantity issued to batches (kg, taken from arrived stock) — chemical × day." className="print-area">
          <DailyUsageMatrix month={month} days={days} chemicals={monthChemicals} batchDaily={daily.batch} />
        </Card>
      )}

      <OpeningStockModal open={openingOpen} onClose={() => setOpeningOpen(false)} />
    </div>
  );
}

function MinLevelInput({ chemicalId, value, onSave }: { chemicalId: string; value: number; onSave: (v: number) => void }) {
  const [v, setV] = useState(String(value ?? 0));
  return (
    <input
      type="number"
      step="0.01"
      value={v}
      onChange={(e) => setV(e.target.value)}
      onBlur={() => { const n = num(v); if (n !== value) onSave(n); }}
      className="w-20 text-right bg-[#fff8dc] border border-amber-400/60 rounded px-1 py-0.5 text-xs no-print"
      title={`Minimum stock level for ${chemicalId}`}
    />
  );
}

function LedgerDetail({ month, ledger, daily, receipts, chemicals }: { month: string; ledger: ChemLedgerRow[]; daily: any; receipts: any[]; chemicals: Chemical[] }) {
  const [chem, setChem] = useState("");
  const selected = ledger.find((l) => l.chemical_id === chem) ?? null;
  const days = monthDays(month).filter((d) => monthOf(d) === month);
  const cut = monthEnd(month) < todayISO() ? monthEnd(month) : todayISO();
  const row = selected;
  let bal = row?.opening ?? 0;
  const lines = days
    .filter((d) => d <= cut)
    .map((d) => {
      const r = daily.receipts.get(chem)?.get(d) ?? 0;
      const b = daily.batch.get(chem)?.get(d) ?? 0;
      const m = daily.manual.get(chem)?.get(d) ?? 0;
      bal = roundKg(bal + r - b - m);
      return { date: d, receipts: r, batch: b, manual: m, closing: bal };
    })
    .filter((x) => x.receipts || x.batch || x.manual);
  const chemReceipts = receipts.filter((r) => r.chemical_id === chem && monthOf(r.date) === month).sort((a, b) => (a.date || "").localeCompare(b.date || ""));

  return (
    <div className="space-y-3">
      <Card className="no-print">
        <div className="flex flex-wrap items-end gap-3">
          <Field label="Chemical" className="min-w-[260px]">
            <YSelect value={chem} onChange={(e) => setChem(e.target.value)} placeholder="Pick a chemical" options={chemicals.map((c) => ({ value: c.id, label: c.name }))} />
          </Field>
          {row && (
            <div className="text-xs text-slate-600 pb-2 flex flex-wrap gap-3">
              <span>Opening: <b>{kg(row.opening)}</b></span>
              <span>Receipts: <b>{kg(row.receipts)}</b></span>
              <span>Issued to batches: <b>{kg(row.issued_batches)}</b></span>
              <span>Manual: <b>{kg(row.issued_manual)}</b></span>
              <span>Closing: <b>{kg(row.closing)}</b></span>
              <Badge tone={row.status === "OK" ? "green" : row.status === "LOW" ? "amber" : "red"}>{row.status}</Badge>
            </div>
          )}
        </div>
      </Card>
      {!row ? (
        <Empty>Pick a chemical to see its receipts and daily movement for {monthLabel(month)}.</Empty>
      ) : (
        <div className="print-area space-y-3">
          <Card title={`${row.name} — receipts in ${monthLabel(month)} (${chemReceipts.length})`}>
            {chemReceipts.length === 0 ? (
              <Empty>No receipts for this chemical in this month.</Empty>
            ) : (
              <RegTable>
                <thead><tr><th>Date</th><th>Bill no.</th><th>Supplier</th><th>Code</th><th className="text-right">Qty kg</th><th className="text-right">Rate/kg</th><th className="text-right">Amount Rs</th><th>Chemical batch no.</th></tr></thead>
                <tbody>
                  {chemReceipts.map((r: any) => (
                    <tr key={r.id}>
                      <td>{fmtDate(r.date)}</td><td>{r.bill_no}</td><td>{r.supplier_name}</td><td>{r.supplier_code}</td>
                      <td className="text-right tabular-nums">{kg(r.qty_kg)}</td><td className="text-right tabular-nums">{fmtRs(r.rate_per_kg)}</td>
                      <td className="text-right tabular-nums">{fmtNum(num(r.qty_kg) * num(r.rate_per_kg), 2)}</td><td className="font-mono text-[11px]">{r.chemical_batch_no}</td>
                    </tr>
                  ))}
                </tbody>
              </RegTable>
            )}
          </Card>
          <Card title={`${row.name} — daily movement in ${monthLabel(month)}`}>
            <RegTable>
              <thead><tr><th>Date</th><th className="text-right">Receipts kg</th><th className="text-right">Issued to batches kg</th><th className="text-right">Manual issues kg</th><th className="text-right">Closing kg</th></tr></thead>
              <tbody>
                <tr className="bg-slate-50"><td className="font-semibold">Opening (previous month closing)</td><td></td><td></td><td></td><td className="text-right tabular-nums font-semibold">{kg(row.opening)}</td></tr>
                {lines.length === 0 && <tr><td colSpan={5} className="text-center text-slate-500 py-3">No movement in this month.</td></tr>}
                {lines.map((x) => (
                  <tr key={x.date}>
                    <td>{fmtDate(x.date)}</td>
                    <td className="text-right tabular-nums">{x.receipts ? kg(x.receipts) : ""}</td>
                    <td className="text-right tabular-nums">{x.batch ? kg(x.batch) : ""}</td>
                    <td className="text-right tabular-nums">{x.manual ? kg(x.manual) : ""}</td>
                    <td className="text-right tabular-nums font-semibold">{kg(x.closing)}</td>
                  </tr>
                ))}
              </tbody>
            </RegTable>
          </Card>
        </div>
      )}
    </div>
  );
}

function DailyStockLedger({ month, days, ledger, daily }: { month: string; days: string[]; ledger: ChemLedgerRow[]; daily: any }) {
  const rows: { date: string; chem: string; receipts: number; batch: number; manual: number; closing: number }[] = [];
  for (const l of ledger) {
    let bal = l.opening;
    for (const d of days) {
      const r = daily.receipts.get(l.chemical_id)?.get(d) ?? 0;
      const b = daily.batch.get(l.chemical_id)?.get(d) ?? 0;
      const m = daily.manual.get(l.chemical_id)?.get(d) ?? 0;
      const openingInMonth = d === monthStart(month) ? l.opening_in_month : 0;
      bal = roundKg(bal + r + openingInMonth - b - m);
      if (r || b || m || openingInMonth) rows.push({ date: d, chem: l.name, receipts: r + openingInMonth, batch: b, manual: m, closing: bal });
    }
  }
  rows.sort((a, b) => a.date.localeCompare(b.date) || a.chem.localeCompare(b.chem));
  if (rows.length === 0) return <Empty>No stock movement in this month.</Empty>;
  return (
    <RegTable>
      <thead><tr><th>Date</th><th>Chemical</th><th className="text-right">Stock in kg (+ receipts / opening)</th><th className="text-right">Issued to batches kg</th><th className="text-right">Manual issues kg</th><th className="text-right">Closing kg</th></tr></thead>
      <tbody>
        {rows.map((r, i) => (
          <tr key={i}>
            <td className="whitespace-nowrap">{fmtDate(r.date)}</td><td>{r.chem}</td>
            <td className="text-right tabular-nums">{r.receipts ? kg(r.receipts) : ""}</td>
            <td className="text-right tabular-nums">{r.batch ? kg(r.batch) : ""}</td>
            <td className="text-right tabular-nums">{r.manual ? kg(r.manual) : ""}</td>
            <td className="text-right tabular-nums font-semibold">{kg(r.closing)}</td>
          </tr>
        ))}
      </tbody>
    </RegTable>
  );
}

function DailyUsageMatrix({ month, days, chemicals, batchDaily }: { month: string; days: string[]; chemicals: Chemical[]; batchDaily: Map<string, Map<string, number>> }) {
  const rows = chemicals.map((c) => {
    const dm = batchDaily.get(c.id);
    const cells = days.map((d) => dm?.get(d) ?? 0);
    const total = cells.reduce((a, v) => a + v, 0);
    return { c, cells, total };
  }).filter((r) => r.total > 0);
  if (rows.length === 0) return <Empty>No chemical was issued to batches in this month.</Empty>;
  return (
    <RegTable>
      <thead>
        <tr>
          <th className="sticky left-0 bg-slate-100">Chemical</th>
          {days.map((d) => <th key={d} className="text-right !px-1">{Number(d.slice(8))}</th>)}
          <th className="text-right">Total kg</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((r) => (
          <tr key={r.c.id}>
            <td className="sticky left-0 bg-white whitespace-nowrap font-medium">{r.c.name}</td>
            {r.cells.map((v, i) => <td key={i} className={cx("text-right tabular-nums !px-1", v > 0 && "bg-amber-50")}>{v > 0 ? kg(v) : ""}</td>)}
            <td className="text-right tabular-nums font-bold">{kg(r.total)}</td>
          </tr>
        ))}
      </tbody>
    </RegTable>
  );
}

function OpeningStockModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { rows, upsert } = useStore();
  const chemicals = useMemo(() => ([...(rows.chemicals ?? [])] as Chemical[]).sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0)), [rows.chemicals]);
  const suppliers = (rows.suppliers ?? []) as Supplier[];
  const existing = (rows.opening_stock ?? []) as OpeningStock[];
  const [draft, setDraft] = useState<Record<string, { stock_on_start: string; start_date: string; opening_batch_no: string; kg_per_bag: string; supplier_code: string }>>({});
  const [busy, setBusy] = useState(false);

  const get = (c: Chemical) => {
    if (draft[c.id]) return draft[c.id];
    const o = existing.find((x) => x.chemical_id === c.id || x.id === c.id);
    return {
      stock_on_start: o ? String(o.stock_on_start ?? "") : "",
      start_date: o?.start_date ?? "",
      opening_batch_no: o?.opening_batch_no ?? "",
      kg_per_bag: o?.kg_per_bag != null ? String(o.kg_per_bag) : "",
      supplier_code: o?.supplier_code ?? "",
    };
  };
  const put = (c: Chemical, patch: Partial<ReturnType<typeof get>>) => setDraft((d) => ({ ...d, [c.id]: { ...get(c), ...patch } }));

  const saveAll = async () => {
    setBusy(true);
    try {
      for (const c of chemicals) {
        if (!draft[c.id]) continue;
        const g = get(c);
        const stock = num(g.stock_on_start);
        if (stock > 0 && !g.start_date) { toast.error(`${c.name}: enter the start date for the opening stock.`); setBusy(false); return; }
        const sup = suppliers.find((s) => s.code === g.supplier_code);
        await upsert("opening_stock", {
          id: c.id, chemical_id: c.id, stock_on_start: stock, start_date: g.start_date || "",
          opening_batch_no: g.opening_batch_no.trim(), kg_per_bag: num(g.kg_per_bag) > 0 ? num(g.kg_per_bag) : null,
          supplier_code: g.supplier_code || "", supplier_name: sup?.name ?? "",
        });
      }
      toast.success("Opening stock saved");
      setDraft({});
      onClose();
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal open={open} title="Opening stock — first month (per chemical)" onClose={onClose} wide footer={<><Btn variant="outline" onClick={onClose}>Cancel</Btn><Btn onClick={saveAll} disabled={busy}>Save opening stock</Btn></>}>
      <p className="text-xs text-slate-600 mb-2">
        Type the opening stock once per chemical. It is used first in FIFO from the start date. Later months open with the previous month's closing automatically — leave other chemicals blank.
      </p>
      <div className="overflow-x-auto border border-slate-300 rounded">
        <table className="w-full text-xs border-collapse">
          <thead className="bg-slate-100">
            <tr><th className="text-left px-1.5 py-1">Chemical</th><th className="text-left px-1.5 py-1">Stock on start date (kg)</th><th className="text-left px-1.5 py-1">Start date</th><th className="text-left px-1.5 py-1">Opening batch no.</th><th className="text-left px-1.5 py-1">Kg per bag</th><th className="text-left px-1.5 py-1">Opening supplier</th></tr>
          </thead>
          <tbody>
            {chemicals.map((c) => {
              const g = get(c);
              return (
                <tr key={c.id} className="border-t border-slate-200">
                  <td className="px-1.5 py-1 font-medium whitespace-nowrap">{c.name}</td>
                  <td className="px-1.5 py-1"><YInput type="number" step="0.01" value={g.stock_on_start} onChange={(e) => put(c, { stock_on_start: e.target.value })} className="!py-1 w-24" /></td>
                  <td className="px-1.5 py-1"><YDate type="date" value={g.start_date} onChange={(e) => put(c, { start_date: e.target.value })} className="!py-1 w-36" /></td>
                  <td className="px-1.5 py-1"><YInput value={g.opening_batch_no} onChange={(e) => put(c, { opening_batch_no: e.target.value })} className="!py-1 w-36" placeholder="Batch no. on bags" /></td>
                  <td className="px-1.5 py-1"><YInput type="number" step="0.01" value={g.kg_per_bag} onChange={(e) => put(c, { kg_per_bag: e.target.value })} className="!py-1 w-20" /></td>
                  <td className="px-1.5 py-1">
                    <YSelect value={g.supplier_code} onChange={(e) => put(c, { supplier_code: e.target.value })} placeholder="—" options={suppliers.map((s) => ({ value: s.code, label: `${s.code} — ${s.name}` }))} className="!py-1 min-w-[200px]" />
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </Modal>
  );
}
