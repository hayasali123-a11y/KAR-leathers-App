import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Printer, Bluetooth, Usb, Cable, FileText, Loader2, Eye } from "lucide-react";
import { toast } from "sonner";
import { print, getSettings, capabilities, type PrinterKind, type TicketDoc } from "@/lib/print/printer";
import { PrintPreview } from "@/components/print-preview";

const OPTIONS: { kind: PrinterKind; label: string; hint: string; icon: typeof Printer; available: () => boolean }[] = [
  { kind: "browser", label: "System / PDF", hint: "Any printer installed on this device, or save as PDF", icon: FileText, available: () => true },
  { kind: "bluetooth", label: "Bluetooth thermal", hint: "ESC/POS over Web Bluetooth", icon: Bluetooth, available: () => capabilities.bluetooth },
  { kind: "usb", label: "USB thermal", hint: "ESC/POS over Web USB", icon: Usb, available: () => capabilities.usb },
  { kind: "serial", label: "Serial thermal", hint: "ESC/POS over Web Serial", icon: Cable, available: () => capabilities.serial },
];


/**
 * Print any ticket from anywhere in the app.
 * Tap prints to the saved default printer; the caret opens a picker so a single
 * receipt can be sent to any supported printer without changing settings.
 */
export function PrintButton({
  doc,
  label = "Print",
  size = "sm",
  variant = "outline",
  iconOnly,
}: {
  doc: () => TicketDoc | Promise<TicketDoc>;
  label?: string;
  size?: "sm" | "default" | "icon";
  variant?: "outline" | "secondary" | "default" | "ghost";
  iconOnly?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState<PrinterKind | "default" | null>(null);
  const [preview, setPreview] = useState<TicketDoc | null>(null);

  const run = async (target?: PrinterKind) => {
    setBusy(target ?? "default");
    try {
      const d = await doc();
      const { via } = await print(d, target ? { target } : undefined);
      toast.success(via === "browser" ? "Sent to system print" : `Sent to ${via} printer`);
      setOpen(false);
    } catch (e: any) {
      toast.error(e?.message ?? "Print failed");
    } finally {
      setBusy(null);
    }
  };

  return (
    <>
      <div className="inline-flex items-center rounded-md overflow-hidden border bg-background">
        <Button
          size={size}
          variant={variant}
          className="rounded-none border-0"
          disabled={busy !== null}
          onClick={() => run()}
          aria-label={label}
        >
          {busy === "default" ? <Loader2 className="w-4 h-4 animate-spin" /> : <Printer className="w-4 h-4" />}
          {!iconOnly && <span className="ml-2">{label}</span>}
        </Button>
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-label="Choose printer"
          className="px-2 self-stretch text-xs text-muted-foreground border-l hover:bg-muted"
        >
          ▾
        </button>
      </div>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader><DialogTitle>Print to…</DialogTitle></DialogHeader>
          <div className="space-y-2">
            {OPTIONS.map((o) => {
              const ok = o.available();
              const Icon = o.icon;
              const isDefault = getSettings().kind === o.kind;
              return (
                <button
                  key={o.kind}
                  type="button"
                  disabled={!ok || busy !== null}
                  onClick={() => run(o.kind)}
                  className="w-full text-left p-3 rounded-lg border flex items-start gap-3 disabled:opacity-50 hover:border-primary transition active:scale-[0.99]"
                >
                  {busy === o.kind ? <Loader2 className="w-5 h-5 mt-0.5 animate-spin" /> : <Icon className="w-5 h-5 mt-0.5" />}
                  <span className="min-w-0">
                    <span className="font-medium block">
                      {o.label}{isDefault ? " · default" : ""}
                    </span>
                    <span className="text-xs text-muted-foreground block">
                      {ok ? o.hint : "Not supported in this browser"}
                    </span>
                  </span>
                </button>
              );
            })}
          </div>
            <button
              type="button"
              disabled={busy !== null}
              onClick={async () => { try { setPreview(await doc()); } catch { toast.error("Could not build the preview"); } }}
              className="w-full text-left p-3 mt-2 rounded-lg border flex items-start gap-3 disabled:opacity-50 hover:border-primary transition active:scale-[0.99]"
            >
              <Eye className="w-5 h-5 mt-0.5" />
              <span className="min-w-0">
                <span className="font-medium block">Preview</span>
                <span className="text-xs text-muted-foreground block">See the receipt exactly as it will print</span>
              </span>
            </button>
          {preview && <PrintPreview doc={preview} className="max-h-[50vh]" />}
          <p className="text-xs text-muted-foreground">
            Thermal printers may ask you to select the device — that is a one-time browser prompt per session.
          </p>
        </DialogContent>
      </Dialog>
    </>
  );
}
