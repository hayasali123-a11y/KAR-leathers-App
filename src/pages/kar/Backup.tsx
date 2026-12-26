import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { useStore } from "@/lib/kar/store";
import { TRANSACTION_TABLES } from "@/lib/kar/seed";
import { TABLES, type Receipt, type TableName } from "@/lib/kar/types";
import { receiptDateFixPatch } from "@/lib/kar/ledger2026";
import { downloadCsv } from "@/lib/kar/db";
import { fmtDate, todayISO } from "@/lib/kar/dates";
import { modalOpen, onHotkeys, useExportKey } from "@/lib/kar/shortcuts";
import { appConfirm } from "@/components/confirm-provider";
import { Badge, Btn, Card, PageHead, RegTable } from "@/components/kar/ui";
import { AlertTriangle, Download, FileJson, RefreshCw, Trash2 } from "lucide-react";

const TABLE_LABEL: Record<string, string> = {
  settings: "Tannery settings (batch numbering)",
  chemicals: "Chemicals",
  suppliers: "Chemical suppliers",
  supplier_map: "Supplier map",
  hide_suppliers: "Hide suppliers",
  ph_master: "pH master",
  holidays: "Holidays (2026 list)",
  recipe_lines: "Recipe lines",
  opening_stock: "Opening stock",
  lots: "Lots",
  soakings: "Soakings",
  batches: "Batches",
  batch_lots: "Batch lots",
  receipts: "Chemical receipts",
  manual_issues: "Manual issues",
  workers: "Form 12 workers",
  attendance_entries: "Attendance entries",
  wage_week_rates: "Wage week rates",
  shifts: "Shifts",
  factory_settings: "Factory settings",
  month_settings: "Month settings",
  national_holidays: "National holidays (monthly)",
  festival_holidays: "Festival holidays (monthly)",
  form15_entries: "Form 15 leave entries",
  form25_remarks: "Form 25 remarks",
};

export default function Backup() {
  const { rows, sync, clearTables, refresh, importLedgerSheets, repairReceiptDates } = useStore();
  const [busy, setBusy] = useState(false);

  const dateIssues = useMemo(() => {
    const p = receiptDateFixPatch((rows.receipts ?? []) as Receipt[]);
    return p.updates.length + p.removeIds.length;
  }, [rows.receipts]);

  const fixReceiptDates = async () => {
    const ok = await appConfirm({
      title: "Correct chemical receipt dates?",
      description:
        "Converts receipt dates stored as DD-MM-YYYY or MM-DD-YYYY to dd-mm-yyyy display (saved as yyyy-mm-dd). Where the day and month are swapped compared with the stock receipts sheet (same chemical, quantity and bill), the date is set to the sheet date. Exact duplicates from the two date forms are removed. No receipt is added.",
      confirmText: "Correct dates",
    });
    if (!ok) return;
    setBusy(true);
    try {
      const res = await repairReceiptDates();
      toast.success(`Corrected ${res.fixed} receipt date(s)${res.removed ? ` and removed ${res.removed} duplicate(s)` : ""}.`);
    } finally {
      setBusy(false);
    }
  };

  const loadLedgerSheets = async () => {
    const ok = await appConfirm({
      title: "Load Sep–Dec 2026 receipts and Sep opening stock?",
      description:
        "This updates Chemical Receipts with the 79 deliveries from the stock receipts sheet (01-09-2026 to 11-12-2026) and sets the 01-09-2026 opening balance of every chemical from the stock ledger sheet. Existing receipts with the same date, chemical and quantity are updated, not duplicated. No receipt, batch or lot is deleted.",
      confirmText: "Load sheet data",
    });
    if (!ok) return;
    setBusy(true);
    try {
      const res = await importLedgerSheets();
      toast.success(`Loaded ${res.receipts} receipts and ${res.opening} opening balances from the sheets.`);
    } finally {
      setBusy(false);
    }
  };

  const counts = useMemo(() => {
    const out: Record<string, number> = {};
    for (const t of TABLES) out[t] = (rows[t] ?? []).length;
    return out;
  }, [rows]);

  const backupJson = () => {
    const payload = {
      app: "KAR Factory Suite",
      exported_at: new Date().toISOString(),
      tables: Object.fromEntries(TABLES.map((t) => [t, rows[t] ?? []])),
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `kar-factory-suite-backup-${todayISO()}.json`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success("JSON backup downloaded (all tables)");
  };

  const csvTable = (t: TableName) => {
    const list = rows[t] ?? [];
    if (!list.length) return toast.info("No rows in " + TABLE_LABEL[t]);
    // union of keys so no column is lost
    const keys = [...new Set(list.flatMap((r) => Object.keys(r)))].filter((k) => k !== "org_id");
    downloadCsv(`kar-${t}-${todayISO()}`, list.map((r) => Object.fromEntries(keys.map((k) => [k, r[k] ?? ""]))));
  };

  const csvAll = () => {
    for (const t of TABLES) if ((rows[t] ?? []).length) csvTable(t);
  };

  useExportKey(csvAll);
  useEffect(() => {
    return onHotkeys((e) => {
      if (e.altKey || e.shiftKey || modalOpen()) return;
      if (e.key.toLowerCase() === "j") {
        e.preventDefault();
        backupJson();
      }
    });
  }, [backupJson]);

  const clearSample = async () => {
    const total = TRANSACTION_TABLES.reduce((a, t) => a + counts[t], 0);
    if (total === 0) return toast.info("There is no transaction data to clear.");
    const ok = await appConfirm({
      title: "Clear all transaction data?",
      description: `This deletes ${total} record(s) from lots, soakings, batches, batch lots, receipts, manual issues, opening stock, attendance, wage-week rates, Form 15 entries and Form 25 remarks — on this device and on the server. Masters (recipe, chemicals, suppliers, holidays, workers, shifts, settings) are kept. Download a JSON backup first. This cannot be undone.`,
      destructive: true,
      confirmText: `Clear ${total} record(s)`,
    });
    if (!ok) return;
    setBusy(true);
    try {
      await clearTables(TRANSACTION_TABLES);
      toast.success("Transaction data cleared. Masters and workers are kept.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div>
      <PageHead
        title="Backup, Export & Admin"
        sub="Everything is stored on this device first and synced to Lovable Cloud. Download a full JSON backup or per-table CSV at any time. CSV export for every register is also on its own screen. Keys: J = JSON backup, E = all CSVs."
      >
        <Btn variant="outline" onClick={() => void refresh()} disabled={sync.syncing}>{sync.syncing ? "Syncing…" : "Sync now"}</Btn>
        <Btn onClick={backupJson}><FileJson size={15} /> Download JSON backup</Btn>
        <Btn variant="outline" onClick={csvAll}><Download size={15} /> Download all CSVs</Btn>
      </PageHead>

      <div className="mb-3 rounded-md border border-slate-300 bg-slate-50 p-3 text-xs text-slate-700 flex flex-wrap items-center gap-2">
        <Badge tone={sync.online ? (sync.serverOk ? "green" : "amber") : "amber"}>{sync.online ? (sync.serverOk ? "Online — synced" : "Online — server pending") : "Offline — saved on device"}</Badge>
        <span>Pending sync operations: <b>{sync.pending}</b></span>
        <span>Last sync: <b>{sync.lastSyncedAt ? new Date(sync.lastSyncedAt).toLocaleString("en-IN") : "not yet"}</b></span>
        {sync.lastError && <span className="text-amber-800">Last message: {String(sync.lastError).slice(0, 140)}</span>}
      </div>

      <Card title="Per-table CSV export" sub="One CSV per table, with every column. Dates in CSV are as stored (ISO) unless the register export formats them dd-mm-yyyy — the register screens have their own formatted CSV buttons.">
        <RegTable>
          <thead><tr><th>Table</th><th>Contents</th><th className="text-right">Rows</th><th>Sync note</th><th></th></tr></thead>
          <tbody>
            {TABLES.map((t) => (
              <tr key={t}>
                <td className="font-mono text-[11px]">{t}</td>
                <td>{TABLE_LABEL[t] ?? t}</td>
                <td className="text-right">{counts[t]}</td>
                <td className="text-[11px] text-slate-500">{TRANSACTION_TABLES.includes(t) ? "Transaction data (cleared by “Clear sample data”)" : "Master / settings"}</td>
                <td><Btn size="sm" variant="outline" onClick={() => csvTable(t)} disabled={counts[t] === 0}><Download size={13} /> CSV</Btn></td>
              </tr>
            ))}
          </tbody>
        </RegTable>
      </Card>

      <Card
        title="Stock ledger sheets — Sep to Dec 2026"
        sub="Load the stock receipts and opening balances exactly as given in the Sep–Dec 2026 sheets. The stock ledger then recalculates from these rows, the batch chemical use and 2-decimal rounding."
        className="mt-3"
      >
        <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <div className="text-xs text-slate-700">
            <b>79 receipts</b> dated 01-09-2026 to 11-12-2026 and <b>33 opening balances</b> dated 31-08-2026 (so 01-09-2026 opens with the sheet's opening balance). Safe to run again: a receipt with the same date, chemical and quantity is updated in place.
          </div>
          <Btn variant="outline" onClick={() => void loadLedgerSheets()} disabled={busy}>
            <RefreshCw size={15} /> {busy ? "Loading…" : "Load sheet data"}
          </Btn>
        </div>
      </Card>

      <Card
        title="Chemical receipt dates — DD-MM-YYYY / MM-DD-YYYY"
        sub="Checks every receipt date already on this device. Dates typed as DD-MM-YYYY or MM-DD-YYYY are saved as yyyy-mm-dd and shown as dd-mm-yyyy. Dates with day and month swapped compared with the stock receipts sheet are set to the sheet date."
        className="mt-3"
      >
        <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <div className="text-xs text-slate-700">
            Receipts on this device: <b>{(rows.receipts ?? []).length}</b>.{" "}
            {dateIssues > 0 ? (
              <span className="text-amber-800"><b>{dateIssues}</b> date(s) need correction.</span>
            ) : (
              <span className="text-emerald-700">All receipt dates are in order.</span>
            )}
          </div>
          <Btn variant="outline" onClick={() => void fixReceiptDates()} disabled={busy}>
            <RefreshCw size={15} /> {busy ? "Working…" : "Correct receipt dates"}
          </Btn>
        </div>
      </Card>

      <Card title="Admin — Clear sample data" sub="Use this before going live, or to wipe test entries. It removes the transaction tables only; masters and Form 12 workers are kept." className="mt-3">
        <div className="rounded-md border border-amber-300 bg-amber-50 p-3 text-xs text-amber-900 flex flex-col md:flex-row md:items-center gap-3 justify-between">
          <div className="flex items-start gap-2">
            <AlertTriangle size={18} className="shrink-0 mt-0.5" />
            <div>
              <b>Transaction tables to clear:</b> {TRANSACTION_TABLES.map((t) => `${TABLE_LABEL[t] ?? t} (${counts[t]})`).join(", ")}.
              <div className="mt-1">Total records: <b>{TRANSACTION_TABLES.reduce((a, t) => a + counts[t], 0)}</b>. This also deletes the cleared rows from the cloud copy. Download the JSON backup first.</div>
            </div>
          </div>
          <Btn variant="danger" onClick={clearSample} disabled={busy}><Trash2 size={15} /> {busy ? "Clearing…" : "Clear sample data"}</Btn>
        </div>
      </Card>

      <p className="text-[11px] text-slate-500 mt-3">
        Note for setup: Module A and Module B use new tables and row-level security. Until the migration <code>supabase/migrations/20261222090000_kar_factory_suite.sql</code> is applied to the Lovable Cloud project, writes stay on this device in the offline outbox (the sync pill shows the pending count) and the app remains fully usable. Printed on {fmtDate(todayISO())}.
      </p>
    </div>
  );
}
