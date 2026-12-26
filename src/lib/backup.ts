import { supabase } from "@/integrations/supabase/client";
import { billNo } from "@/lib/print/tickets";

export const BACKUP_TABLES = [
  "customers",
  "inventory_items",
  "tokens",
  "sales",
  "sale_items",
  "sale_payments",
  "stock_movements",
  "expenses",
  "day_closes",
] as const;

export type BackupFile = {
  app: "cds-chisty";
  version: 1;
  created_at: string;
  local: Record<string, unknown>;
  tables: Record<string, any[]>;
};

const LOCAL_KEYS = ["cds.receipt.settings.v1", "cds.service.rates", "cds.stock.categories"];

function localSnapshot(): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  if (typeof window === "undefined") return out;
  for (const k of LOCAL_KEYS) {
    const v = window.localStorage.getItem(k);
    if (v != null) out[k] = v;
  }
  return out;
}

export async function buildBackup(): Promise<BackupFile> {
  const tables: Record<string, any[]> = {};
  for (const t of BACKUP_TABLES) {
    const { data, error } = await supabase.from(t as any).select("*");
    if (error) throw error;
    tables[t] = data ?? [];
  }
  return { app: "cds-chisty", version: 1, created_at: new Date().toISOString(), local: localSnapshot(), tables };
}

export function downloadFile(name: string, content: string, type = "application/json") {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const a = document.createElement("a");
  a.href = url; a.download = name; a.click();
  URL.revokeObjectURL(url);
}

export async function downloadBackup() {
  const b = await buildBackup();
  const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, "-");
  downloadFile(`cds-backup-${stamp}.json`, JSON.stringify(b, null, 2));
  return b;
}

export function toCsv(rows: any[]): string {
  if (!rows.length) return "";
  const cols = Array.from(rows.reduce<Set<string>>((s, r) => { Object.keys(r).forEach((k) => s.add(k)); return s; }, new Set()));
  const esc = (v: any) => `"${String(v ?? "").replace(/"/g, '""')}"`;
  return [cols.join(","), ...rows.map((r) => cols.map((c) => esc(r[c])).join(","))].join("\n");
}

/** Export every table as CSV files (one download each). */
export async function exportAllCsv() {
  const b = await buildBackup();
  const stamp = new Date().toISOString().slice(0, 10);
  for (const [t, rows] of Object.entries(b.tables)) {
    if (!rows.length) continue;
    downloadFile(`${t}-${stamp}.csv`, toCsv(rows), "text/csv");
    await new Promise((r) => setTimeout(r, 250));
  }
  return b;
}

/** Restore a backup file: upserts rows by id, keeps existing data. */
export async function restoreBackup(file: File) {
  const parsed = JSON.parse(await file.text()) as BackupFile;
  if (parsed?.app !== "cds-chisty" || !parsed.tables) throw new Error("Not a CDS CHISTY backup file");
  const counts: Record<string, number> = {};
  for (const t of BACKUP_TABLES) {
    const rows = parsed.tables[t] ?? [];
    if (!rows.length) continue;
    const { error } = await supabase.from(t as any).upsert(rows as any, { onConflict: t === "day_closes" ? "day" : "id" });
    if (error) throw new Error(`${t}: ${error.message}`);
    counts[t] = rows.length;
  }
  if (parsed.local && typeof window !== "undefined") {
    for (const [k, v] of Object.entries(parsed.local)) {
      if (typeof v === "string") window.localStorage.setItem(k, v);
    }
  }
  return counts;
}

/** Export every past receipt (one row per sold line, with bill totals). */
export async function exportReceiptsCsv() {
  const [{ data: sales, error: e1 }, { data: items, error: e2 }] = await Promise.all([
    supabase.from("sales").select("*").order("created_at", { ascending: false }),
    supabase.from("sale_items").select("*"),
  ]);
  if (e1) throw e1;
  if (e2) throw e2;
  const byId = new Map<string, any[]>();
  for (const li of items ?? []) {
    const arr = byId.get(li.sale_id) ?? [];
    arr.push(li);
    byId.set(li.sale_id, arr);
  }
  const rows: any[] = [];
  for (const s of sales ?? []) {
    const lines = byId.get(s.id) ?? [];
    if (!lines.length) {
      rows.push({
        bill_no: billNo(s.id, s.created_at), date: s.created_at, customer: s.customer_name ?? "Walk-in",
        item: "", quantity: "", unit_price: "", line_total: "",
        subtotal: s.subtotal, discount: s.discount, total: s.total, payment_method: s.payment_method,
      });
      continue;
    }
    for (const li of lines) {
      rows.push({
        bill_no: billNo(s.id, s.created_at), date: s.created_at, customer: s.customer_name ?? "Walk-in",
        item: li.name, quantity: li.quantity, unit_price: li.unit_price, line_total: li.line_total,
        subtotal: s.subtotal, discount: s.discount, total: s.total, payment_method: s.payment_method,
      });
    }
  }
  if (!rows.length) throw new Error("No receipts to export yet");
  downloadFile(`receipts-${new Date().toISOString().slice(0, 10)}.csv`, toCsv(rows), "text/csv");
  return sales?.length ?? 0;
}
