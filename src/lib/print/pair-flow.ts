// Drives the animated "Pair your printer" dialog.
// printer.ts calls runPairing(); the dialog (components/pair-printer-dialog.tsx) shows the steps
// and the user taps "Search" - that tap is the gesture browsers require to open the device list.

export type PairKind = "bluetooth" | "usb" | "serial";
export type PairPhase = "idle" | "intro" | "searching" | "connecting" | "success" | "error";
export type PairState = { open: boolean; kind: PairKind; phase: PairPhase; deviceName?: string; error?: string };

let state: PairState = { open: false, kind: "bluetooth", phase: "idle" };
const subs = new Set<() => void>();
let hosts = 0;

export const getPairState = () => state;
export const isPairBusy = () => state.phase === "searching" || state.phase === "connecting";
export function subscribePair(fn: () => void) { subs.add(fn); return () => { subs.delete(fn); }; }
function set(p: Partial<PairState>) { state = { ...state, ...p }; subs.forEach((f) => f()); }

/** The dialog registers itself so pairing still works (without the dialog) if it is not on screen. */
export function registerPairHost() { hosts++; return () => { hosts--; }; }

type Session = { start: () => void; cancel: () => void };
let session: Session | null = null;

/**
 * Why pairing cannot work on this screen (null when it can). Checked before the person taps
 * Search, so they are told the real reason instead of a vague failure.
 */
export function pairSupportProblem(kind: PairKind): string | null {
  if (typeof window === "undefined") return null;
  const nav: any = navigator;
  if (window.self !== window.top) {
    return "This app is open inside another page (for example the Lovable preview). Open it in its own Chrome tab, or install it on the phone, and pair there.";
  }
  if (!window.isSecureContext) return "Printer pairing needs a secure (https) connection.";
  const has = kind === "bluetooth" ? "bluetooth" in nav : kind === "usb" ? "usb" in nav : "serial" in nav;
  if (!has) {
    return kind === "bluetooth"
      ? "This browser cannot pair Bluetooth printers. Open the app in Chrome on Android."
      : "This browser cannot pair USB / serial printers. Open the app in Chrome or Edge.";
  }
  return null;
}

/** Turn browser errors into plain words. */
export function friendlyPairError(kind: PairKind, e: any): string {
  const name = e?.name ?? "";
  const msg = String(e?.message ?? e ?? "");
  if (name === "NotFoundError" || /cancel|chooser|no device selected|no port selected/i.test(msg)) {
    return "No printer was chosen. Switch the printer on, keep it close, and try again.";
  }
  if (typeof window !== "undefined" && window.self !== window.top && (name === "NotAllowedError" || name === "SecurityError")) {
    return "This app is open inside another page, which blocks printer pairing. Open it in its own Chrome tab and try again.";
  }
  if (name === "NotAllowedError" || name === "SecurityError") {
    return kind === "bluetooth"
      ? "Bluetooth permission was blocked. Allow Bluetooth for this site in your browser settings, then try again."
      : "Permission was blocked. Allow access for this site, then try again.";
  }
  if (/adapter|bluetooth.*(off|unavailable)/i.test(msg)) return "Bluetooth is switched off on this phone. Turn it on and try again.";
  if (/writable characteristic/i.test(msg)) return "That device does not look like a receipt printer. Choose your printer from the list.";
  if (/gatt server|gatt.*disconnected|connection failed|not connected/i.test(msg)) {
    return "The printer disconnected. Switch it off and on, keep it close, and try again.";
  }
  if (/GATT|connect|network/i.test(msg)) return "Could not connect. Keep the printer close, make sure it is on and not connected to another phone, then try again.";
  if (/not supported/i.test(msg)) return msg;
  return msg || "Pairing did not finish. Please try again.";
}

/**
 * Show the pairing dialog and run `raw` (the real browser pairing) when the user taps Search.
 * Resolves with the paired device; rejects if the user closes the dialog.
 */
export function runPairing<T extends { name: string }>(
  kind: PairKind,
  raw: (step: (p: "connecting") => void) => Promise<T>,
): Promise<T> {
  if (typeof document === "undefined" || hosts === 0) return raw(() => {});
  if (session) session.cancel();
  return new Promise<T>((resolve, reject) => {
    let closeTimer: ReturnType<typeof setTimeout> | undefined;
    session = {
      start: () => {
        if (state.phase === "searching" || state.phase === "connecting") return;
        set({ phase: "searching", error: undefined });
        // raw() opens the browser's own device list right away, inside the tap
        raw((p) => set({ phase: p }))
          .then((r) => {
            set({ phase: "success", deviceName: r.name });
            resolve(r);
            session = null;
            closeTimer = setTimeout(() => set({ open: false, phase: "idle" }), 1700);
          })
          .catch((e) => set({ phase: "error", error: friendlyPairError(kind, e) }));
      },
      cancel: () => {
        if (closeTimer) clearTimeout(closeTimer);
        reject(new Error("Pairing cancelled"));
      },
    };
    set({ open: true, kind, phase: "intro", deviceName: undefined, error: undefined });
  });
}

export function startPairing() { session?.start(); }

export function closePairing() {
  const s = session;
  session = null;
  set({ open: false, phase: "idle" });
  s?.cancel();
}