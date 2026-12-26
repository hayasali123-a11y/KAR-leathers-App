import { useCallback, useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { money } from "@/lib/format";
import { toast } from "sonner";
import { upiPayload, getReceiptSettings } from "@/lib/print/receipt-settings";
import { Loader2, QrCode } from "lucide-react";

type Props = {
  amount: number;
  disabled?: boolean;
  /** called once the counter confirms the customer's UPI payment landed */
  onPaid: (method?: string) => void;
};

export function UpiQrPay({ amount, disabled, onPaid }: Props) {
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState(false);
  const [qrUrl, setQrUrl] = useState("");

  const show = useCallback(async () => {
    if (amount <= 0) return toast.error("Nothing to charge");
    const payload = upiPayload(amount, "CDS CHISTY bill");
    if (!payload) return toast.error("Add your UPI ID in Settings → Receipt first");
    setBusy(true);
    try {
      const QR = await import("qrcode");
      setQrUrl(await QR.toDataURL(payload, { margin: 1, width: 512 }));
      setOpen(true);
    } catch (e: any) {
      toast.error(e?.message ?? "Could not create QR");
    } finally {
      setBusy(false);
    }
  }, [amount]);

  const upiId = getReceiptSettings().upiId.trim();

  return (
    <>
      <Button variant="secondary" className="w-full h-11" disabled={disabled || busy} onClick={show}>
        {busy ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <QrCode className="w-4 h-4 mr-2" />}
        Show UPI QR — {money(amount)}
      </Button>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>Scan to pay {money(amount)}</DialogTitle>
          </DialogHeader>
          <div className="flex flex-col items-center gap-3">
            {qrUrl && (
              // long-press / drag must not open the browser's "save image / search" menu
              <div
                className="rounded-lg border bg-white p-2 select-none"
                style={{ WebkitTouchCallout: "none" }}
                onContextMenu={(e) => e.preventDefault()}
              >
                <img
                  src={qrUrl}
                  alt="UPI payment QR code"
                  draggable={false}
                  onContextMenu={(e) => e.preventDefault()}
                  className="w-56 h-56 pointer-events-none select-none"
                />
              </div>
            )}
            {upiId && <p className="text-xs text-muted-foreground">{upiId}</p>}
            <p className="text-xs text-muted-foreground text-center">
              Customer scans with any UPI app (GPay, PhonePe, Paytm) and pays. Confirm below only once
              the money shows in your UPI app.
            </p>
            <Button
              className="w-full h-11"
              onClick={() => { setOpen(false); onPaid("upi"); }}
            >
              Payment received — complete sale
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}