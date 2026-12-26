import { useEffect, useRef, useSyncExternalStore } from "react";
import { Bluetooth, Usb, Cable, Printer, AlertTriangle, Search, RotateCw } from "lucide-react";
import { Dialog, DialogContent, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import {
  getPairState, subscribePair, startPairing, closePairing, registerPairHost, pairSupportProblem, isPairBusy,
  type PairKind, type PairPhase,
} from "@/lib/print/pair-flow";
import { vibrate, playChime } from "@/lib/effects";

const KINDS: Record<PairKind, { icon: typeof Bluetooth; label: string; steps: string[] }> = {
  bluetooth: {
    icon: Bluetooth,
    label: "Bluetooth printer",
    steps: [
      "Switch the printer on and keep it close to this phone.",
      "Make sure Bluetooth is on for this phone.",
      "Tap Search, then choose your printer from the list.",
    ],
  },
  usb: {
    icon: Usb,
    label: "USB printer",
    steps: [
      "Connect the printer with its USB cable.",
      "Switch the printer on.",
      "Tap Search, then choose the printer from the list.",
    ],
  },
  serial: {
    icon: Cable,
    label: "Serial printer",
    steps: [
      "Connect the printer's serial / USB-serial cable.",
      "Switch the printer on.",
      "Tap Search, then choose the port from the list.",
    ],
  },
};

const TIPS: Record<PairKind, string[]> = {
  bluetooth: [
    "Switch the printer off and on, and keep it within one metre of the phone.",
    "Close the printer's other app or any other phone that is connected to it.",
    "Not in the list at all? Many cheap printers only use Classic Bluetooth, which browsers cannot use. Try the printer's BLE mode, a USB cable, or Browser printing.",
  ],
  usb: [
    "Use a USB (OTG) cable and switch the printer on before pairing.",
    "Unplug the cable and plug it in again, then try once more.",
  ],
  serial: [
    "Check the serial / USB-serial cable and switch the printer on.",
    "Unplug the cable and plug it in again, then try once more.",
  ],
};

const CSS = `
@keyframes pf-ring { 0% { transform: scale(.55); opacity: .55 } 100% { transform: scale(1.35); opacity: 0 } }
@keyframes pf-float { 0%,100% { transform: translateY(0) } 50% { transform: translateY(-4px) } }
@keyframes pf-pop { 0% { transform: scale(.4); opacity: 0 } 60% { transform: scale(1.12); opacity: 1 } 100% { transform: scale(1) } }
@keyframes pf-draw { to { stroke-dashoffset: 0 } }
@keyframes pf-burst { 0% { transform: scale(.6); opacity: .7 } 100% { transform: scale(1.9); opacity: 0 } }
@keyframes pf-shake { 0%,100% { transform: translateX(0) } 20% { transform: translateX(-7px) } 40% { transform: translateX(6px) } 60% { transform: translateX(-4px) } 80% { transform: translateX(3px) } }
@keyframes pf-slide { 0% { transform: translateX(-100%) } 100% { transform: translateX(260%) } }
@keyframes pf-step { 0% { opacity: 0; transform: translateY(8px) } 100% { opacity: 1; transform: none } }
.pf-ring { animation: pf-ring 2.4s cubic-bezier(.2,.6,.3,1) infinite }
.pf-float { animation: pf-float 2.2s ease-in-out infinite }
.pf-pop { animation: pf-pop .55s cubic-bezier(.2,.9,.3,1.2) both }
.pf-draw { stroke-dasharray: 34; stroke-dashoffset: 34; animation: pf-draw .45s .3s ease-out forwards }
.pf-burst { animation: pf-burst .9s .15s ease-out both }
.pf-shake { animation: pf-shake .5s ease-in-out }
.pf-slide { animation: pf-slide 1.3s ease-in-out infinite }
.pf-step { opacity: 0; animation: pf-step .4s ease-out forwards }
@media (prefers-reduced-motion: reduce) {
  .pf-ring, .pf-float, .pf-pop, .pf-burst, .pf-shake, .pf-slide, .pf-step { animation: none !important; opacity: 1 }
  .pf-draw { animation: none; stroke-dashoffset: 0 }
}
`;

/** Small status icon shown inline with the title — part of the same panel, not a separate graphic. */
function StatusIcon({ phase, Icon }: { phase: PairPhase; Icon: typeof Bluetooth }) {
  const scanning = phase === "searching" || phase === "connecting";
  const base = "grid h-11 w-11 shrink-0 place-items-center rounded-xl";
  if (phase === "success") {
    return (
      <span className={`${base} pf-pop bg-emerald-500 text-white`}>
        <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
          <path className="pf-draw" d="M5 12.5l4.5 4.5L19 7.5" />
        </svg>
      </span>
    );
  }
  if (phase === "error") {
    return (
      <span className={`${base} pf-shake bg-destructive/10 text-destructive`}>
        <AlertTriangle className="h-5 w-5" />
      </span>
    );
  }
  return (
    <span className={`${base} relative bg-primary/10 text-primary`}>
      {scanning && <span className="pf-ring absolute inset-0 rounded-xl border-2 border-primary/40" />}
      {phase === "connecting" ? <Printer className="h-5 w-5" /> : <Icon className="h-5 w-5" />}
    </span>
  );
}

export function PairPrinterDialog() {
  const st = useSyncExternalStore(subscribePair, getPairState, getPairState);
  const K = KINDS[st.kind];
  const last = useRef<PairPhase>("idle");
  const problem = st.open ? pairSupportProblem(st.kind) : null;

  useEffect(() => registerPairHost(), []);

  // little buzz / chime when it works or fails
  useEffect(() => {
    if (last.current !== st.phase) {
      if (st.phase === "success") { playChime(); vibrate([16, 40, 24]); }
      if (st.phase === "error") vibrate([30, 50, 30]);
      last.current = st.phase;
    }
  }, [st.phase]);

  return (
    <Dialog open={st.open} onOpenChange={(o) => { if (!o && !isPairBusy()) closePairing(); }}>
      {/* while the phone's own device list is open, taps/escape must not close this dialog */}
      <DialogContent
        className="sm:max-w-sm text-left"
        onInteractOutside={(e) => { if (isPairBusy()) e.preventDefault(); }}
        onEscapeKeyDown={(e) => { if (isPairBusy()) e.preventDefault(); }}
        onPointerDownOutside={(e) => { if (isPairBusy()) e.preventDefault(); }}
        onFocusOutside={(e) => e.preventDefault()}
      >
        <style>{CSS}</style>

        {st.phase === "intro" && (
          <>
            <div className="flex items-center gap-3 text-left">
              <StatusIcon phase={st.phase} Icon={K.icon} />
              <div>
                <DialogTitle className="text-lg">Pair your printer</DialogTitle>
                <DialogDescription className="mt-0.5">{K.label}</DialogDescription>
              </div>
            </div>
            {problem ? (
              <div className="rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-left text-sm">{problem}</div>
            ) : (
            <ol className="space-y-2 text-left text-sm">
              {K.steps.map((t, i) => (
                <li key={i} className="pf-step flex items-start gap-3 rounded-lg bg-muted/60 px-3 py-2" style={{ animationDelay: `${120 + i * 110}ms` }}>
                  <span className="mt-px grid h-5 w-5 shrink-0 place-items-center rounded-full bg-primary text-[11px] font-semibold text-primary-foreground">{i + 1}</span>
                  <span>{t}</span>
                </li>
              ))}
            </ol>
            )}
            <div className="grid grid-cols-2 gap-2">
              <Button variant="outline" onClick={closePairing}>Cancel</Button>
              <Button onClick={startPairing} disabled={!!problem}><Search className="mr-1.5 h-4 w-4" /> Search</Button>
            </div>
          </>
        )}

        {st.phase === "searching" && (
          <>
            <div className="flex items-center gap-3 text-left">
              <StatusIcon phase={st.phase} Icon={K.icon} />
              <div>
                <DialogTitle className="text-lg">Looking for printers…</DialogTitle>
                <DialogDescription className="mt-0.5">Choose your printer from the list your phone shows.</DialogDescription>
              </div>
            </div>
            <div className="relative h-1.5 w-full overflow-hidden rounded-full bg-muted">
              <span className="pf-slide absolute inset-y-0 left-0 w-1/3 rounded-full bg-primary" />
            </div>
            <Button variant="ghost" onClick={closePairing}>Cancel</Button>
          </>
        )}

        {st.phase === "connecting" && (
          <>
            <div className="flex items-center gap-3 text-left">
              <StatusIcon phase={st.phase} Icon={K.icon} />
              <div>
                <DialogTitle className="text-lg">Connecting…</DialogTitle>
                <DialogDescription className="mt-0.5">Setting up the printer. This takes a few seconds.</DialogDescription>
              </div>
            </div>
            <div className="relative h-1.5 w-full overflow-hidden rounded-full bg-muted">
              <span className="pf-slide absolute inset-y-0 left-0 w-1/3 rounded-full bg-primary" />
            </div>
          </>
        )}

        {st.phase === "success" && (
          <div className="flex items-center gap-3 text-left">
            <StatusIcon phase={st.phase} Icon={K.icon} />
            <div>
              <DialogTitle className="text-lg">Printer ready</DialogTitle>
              <DialogDescription className="mt-0.5 font-medium text-foreground">{st.deviceName}</DialogDescription>
            </div>
          </div>
        )}

        {st.phase === "error" && (
          <>
            <div className="flex items-center gap-3 text-left">
              <StatusIcon phase={st.phase} Icon={K.icon} />
              <div>
                <DialogTitle className="text-lg">Couldn't pair</DialogTitle>
                <DialogDescription className="mt-0.5">{st.error}</DialogDescription>
              </div>
            </div>
            <ul className="space-y-1.5 rounded-lg bg-muted/60 px-3 py-2 text-left text-xs text-muted-foreground list-disc list-inside">
              {TIPS[st.kind].map((t, i) => <li key={i}>{t}</li>)}
            </ul>
            <div className="grid grid-cols-2 gap-2">
              <Button variant="outline" onClick={closePairing}>Close</Button>
              <Button onClick={startPairing}><RotateCw className="mr-1.5 h-4 w-4" /> Try again</Button>
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
