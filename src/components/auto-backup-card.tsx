import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import { DatabaseBackup, Download, Share2, RotateCcw, RefreshCw, CheckCircle2, CloudOff } from "lucide-react";
import { appConfirm } from "@/components/confirm-provider";
import { useRole, useSession } from "@/lib/auth-hooks";
import {
  autoBackupEnabled, setAutoBackupEnabled, listSnapshots, runBackup, downloadSnapshot, shareSnapshot,
  restoreSnapshot, onBackupsChanged, type SnapshotInfo,
} from "@/lib/auto-backup";
import { localDay, dayLabel } from "@/lib/format";

const kb = (n: number) => (n > 1_048_576 ? `${(n / 1_048_576).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);
const clock = (iso: string) => new Date(iso).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" });

export function AutoBackupCard() {
  const { user } = useSession();
  const { isAdmin } = useRole(user?.id);
  const [on, setOn] = useState(autoBackupEnabled());
  const [list, setList] = useState<SnapshotInfo[]>([]);
  const [busy, setBusy] = useState<string | null>(null);

  const refresh = useCallback(() => { void listSnapshots().then(setList).catch(() => {}); }, []);
  useEffect(() => { refresh(); return onBackupsChanged(refresh); }, [refresh]);

  const today = localDay();
  const latest = list[0];
  const sales = (i: SnapshotInfo) => i.counts.sales ?? 0;
  const records = (i: SnapshotInfo) => Object.values(i.counts).reduce((a, b) => a + b, 0);

  const act = async (key: string, fn: () => Promise<void>) => {
    setBusy(key);
    try { await fn(); } catch (e: any) { toast.error(e?.message ?? "Something went wrong"); } finally { setBusy(null); }
  };

  return (
    <Card className="p-5 space-y-4">
      <div className="flex items-center gap-2">
        <DatabaseBackup className="w-4 h-4" />
        <h2 className="font-display font-semibold">Automatic backup</h2>
        <Badge variant="secondary" className="ml-auto">{on ? "On" : "Off"}</Badge>
      </div>

      <div className="flex items-center justify-between border rounded-lg p-3">
        <div className="pr-3">
          <div className="text-sm font-medium">Back up automatically</div>
          <div className="text-xs text-muted-foreground">
            Today's data is saved on this phone every half hour, when you leave the app and after closing the day. The last 30 days are kept.
          </div>
        </div>
        <Switch checked={on} onCheckedChange={(v) => { setOn(v); setAutoBackupEnabled(v); }} />
      </div>

      <div className="rounded-lg bg-muted/50 p-3 text-sm flex flex-wrap items-start gap-3">
        {latest ? (
          <>
            {latest.source === "server" ? <CheckCircle2 className="w-4 h-4 mt-0.5 text-emerald-600 shrink-0" /> : <CloudOff className="w-4 h-4 mt-0.5 text-amber-600 shrink-0" />}
            <div className="min-w-0 flex-1 basis-44">
              <div className="font-medium">
                Last backup: {latest.day === today ? "today" : dayLabel(latest.day)} at {clock(latest.created_at)}
              </div>
              <div className="text-xs text-muted-foreground">
                {records(latest)} records · {sales(latest)} sales · {kb(latest.bytes)}
                {latest.source === "phone" && " · made from the copy on this phone (offline)"}
              </div>
            </div>
          </>
        ) : (
          <span className="text-muted-foreground">No backup yet. Tap “Back up now”.</span>
        )}
        <Button
          size="sm" variant="outline" className="w-full sm:w-auto sm:ml-auto shrink-0"
          disabled={busy === "now"}
          onClick={() => act("now", async () => { const r = await runBackup("manual"); r ? toast.success("Backup saved") : toast.error("Backup failed"); })}
        >
          <RefreshCw className={`w-3.5 h-3.5 mr-1 ${busy === "now" ? "animate-spin" : ""}`} /> Back up now
        </Button>
      </div>

      {!!list.length && (
        <div className="divide-y rounded-lg border">
          {list.slice(0, 10).map((s) => (
            <div key={s.day} className="p-3 flex items-center gap-2">
              <div className="min-w-0 flex-1">
                <div className="text-sm font-medium">{s.day === today ? "Today" : dayLabel(s.day)}</div>
                <div className="text-xs text-muted-foreground">{sales(s)} sales · {records(s)} records · {kb(s.bytes)}</div>
              </div>
              <Button size="icon" variant="ghost" aria-label="Download backup" disabled={!!busy}
                onClick={() => act("d" + s.day, () => downloadSnapshot(s.day))}><Download className="w-4 h-4" /></Button>
              <Button size="icon" variant="ghost" aria-label="Share backup" disabled={!!busy}
                onClick={() => act("s" + s.day, async () => { const r = await shareSnapshot(s.day); if (r === "downloaded") toast.success("Saved to your phone"); })}><Share2 className="w-4 h-4" /></Button>
              {isAdmin && (
                <Button size="icon" variant="ghost" aria-label="Restore backup" disabled={!!busy}
                  onClick={() => act("r" + s.day, async () => {
                    if (!(await appConfirm({ title: `Restore the backup of ${s.day === today ? "today" : dayLabel(s.day)}?`, description: "Records in the backup replace records with the same id. Nothing else is deleted.", confirmText: "Restore" }))) return;
                    const c = await restoreSnapshot(s.day);
                    toast.success(`Restored ${Object.values(c).reduce((a, b) => a + b, 0)} records`);
                    setTimeout(() => window.location.reload(), 900);
                  })}><RotateCcw className="w-4 h-4" /></Button>
              )}
            </div>
          ))}
        </div>
      )}
    </Card>
  );
}