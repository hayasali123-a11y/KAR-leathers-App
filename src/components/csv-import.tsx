import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogFooter } from "@/components/ui/dialog";
import { Upload, FileSpreadsheet } from "lucide-react";
import { toast } from "sonner";
import { parseCsvObjects } from "@/lib/csv";
import { writeOrQueue } from "@/lib/offline/sync";

type Props = {
  table: string;
  title: string;
  /** Headers shown in the sample template, in order. */
  template: string[];
  /** Map a CSV row to an insert payload, or null to skip the row. */
  mapRow: (row: Record<string, string>) => Record<string, any> | null;
  /** Called with the imported payloads so the caller can merge them into state. */
  onDone: (rows: Record<string, any>[]) => void;
};

export function CsvImport({ table, title, template, mapRow, onDone }: Props) {
  const [open, setOpen] = useState(false);
  const [rows, setRows] = useState<Record<string, any>[]>([]);
  const [fileName, setFileName] = useState("");
  const [busy, setBusy] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const onFile = async (file: File) => {
    try {
      const text = await file.text();
      const parsed = parseCsvObjects(text);
      const mapped = parsed.map(mapRow).filter(Boolean) as Record<string, any>[];
      setFileName(file.name);
      setRows(mapped);
      if (!mapped.length) toast.error("No valid rows found — check the column headers");
    } catch {
      toast.error("Could not read that file");
    }
  };

  const downloadTemplate = () => {
    const csv = template.join(",") + "\n";
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
    const a = document.createElement("a");
    a.href = url; a.download = `${table}-template.csv`; a.click();
    URL.revokeObjectURL(url);
  };

  const run = async () => {
    setBusy(true);
    let ok = 0;
    let queued = 0;
    try {
      for (const payload of rows) {
        const online = await writeOrQueue({
          kind: "insert",
          table,
          payload: { id: crypto.randomUUID(), ...payload },
        });
        ok++;
        if (!online) queued++;
      }
      toast.success(`Imported ${ok} row${ok === 1 ? "" : "s"}${queued ? ` (${queued} queued offline)` : ""}`);
      setOpen(false);
      setRows([]);
      setFileName("");
      onDone(rows);
    } catch (e: any) {
      toast.error(e?.message ?? "Import failed");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(v) => { setOpen(v); if (!v) { setRows([]); setFileName(""); } }}>
      <DialogTrigger asChild>
        <Button variant="outline" size="sm"><Upload className="w-4 h-4 mr-1" /> Import</Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader><DialogTitle>{title}</DialogTitle></DialogHeader>
        <div className="space-y-3">
          <p className="text-xs text-muted-foreground">
            Upload a CSV with these columns: <b>{template.join(", ")}</b>. Extra columns are ignored.
          </p>
          <input
            ref={inputRef}
            type="file"
            accept=".csv,text/csv"
            className="hidden"
            onChange={(e) => { const f = e.target.files?.[0]; if (f) onFile(f); e.target.value = ""; }}
          />
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" size="sm" onClick={() => inputRef.current?.click()}>
              <FileSpreadsheet className="w-4 h-4 mr-1" /> Choose CSV
            </Button>
            <Button variant="ghost" size="sm" onClick={downloadTemplate}>Download template</Button>
          </div>
          {fileName && (
            <div className="text-sm border rounded-md p-3">
              <div className="font-medium truncate">{fileName}</div>
              <div className="text-muted-foreground text-xs">{rows.length} valid row{rows.length === 1 ? "" : "s"} ready</div>
            </div>
          )}
          {!!rows.length && (
            <div className="max-h-40 overflow-auto border rounded-md text-xs">
              {rows.slice(0, 20).map((r, i) => (
                <div key={i} className="px-3 py-1.5 border-b last:border-0 truncate">
                  {String(r.name ?? Object.values(r)[0] ?? "")}
                </div>
              ))}
            </div>
          )}
        </div>
        <DialogFooter className="gap-2">
          <Button variant="outline" onClick={() => setOpen(false)} className="sm:w-auto w-full">Cancel</Button>
          <Button onClick={run} disabled={busy || !rows.length} className="sm:w-auto w-full">
            Import {rows.length ? `${rows.length}` : ""}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
