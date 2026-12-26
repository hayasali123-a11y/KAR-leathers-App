import { useEffect, useLayoutEffect, useRef } from "react";
import { useLocation } from "@tanstack/react-router";
import { toast } from "sonner";
import { PairPrinterDialog } from "@/components/pair-printer-dialog";
import { useSyncStatus } from "@/lib/offline/hooks";
import { richOn } from "@/lib/effects";
import { startAutoBackup } from "@/lib/auto-backup";

/**
 * Makes the web app feel like an installed app:
 *  - no blue tap flash, no double-tap delay, no accidental text selection or pull-to-refresh
 *  - buttons, tabs and links "press in" when touched
 *  - pages fade / slide in when you move between screens
 *  - clear messages when the phone goes offline and when it has synced again
 */
const FEEL_CSS = `
html {
  -webkit-tap-highlight-color: transparent;
  touch-action: manipulation;
  overscroll-behavior-y: none;
  -webkit-text-size-adjust: 100%;
}
body {
  -webkit-touch-callout: none;
  -webkit-user-select: none;
  user-select: none;
  -webkit-font-smoothing: antialiased;
}
img, a { -webkit-user-drag: none; -webkit-touch-callout: none; }
input, textarea, select, [contenteditable="true"], .selectable {
  -webkit-user-select: text;
  user-select: text;
}
button:not(:disabled), [role="button"], [role="tab"], [role="option"], [role="menuitem"], a[href], summary, .press {
  transition: transform .16s cubic-bezier(.2,.8,.2,1), background-color .2s ease, border-color .2s ease, box-shadow .2s ease, opacity .2s ease;
}
@media (hover: none) {
  button:not(:disabled):active, [role="button"]:active, [role="tab"]:active, a[href]:active, .press:active {
    transform: scale(.965);
  }
}
html.fx-off button, html.fx-off [role="tab"], html.fx-off a[href] { transition-duration: 0s !important; }
@media (prefers-reduced-motion: reduce) {
  button, [role="tab"], a[href], .press { transition: none !important; transform: none !important; }
}
`;

/** No browser long-press / right-click menus ("Save image", "Open in new tab"...) - except in text fields. */
function NativeFeel() {
  useEffect(() => {
    const onMenu = (e: Event) => {
      const t = e.target as HTMLElement | null;
      if (t?.closest?.("input, textarea, [contenteditable='true'], .selectable")) return;
      e.preventDefault();
    };
    const onDrag = (e: Event) => {
      const t = e.target as HTMLElement | null;
      if (t?.tagName === "IMG" || t?.closest?.("a[href]")) e.preventDefault();
    };
    document.addEventListener("contextmenu", onMenu);
    document.addEventListener("dragstart", onDrag);
    return () => {
      document.removeEventListener("contextmenu", onMenu);
      document.removeEventListener("dragstart", onDrag);
    };
  }, []);
  return null;
}

function RouteTransition() {
  const { pathname } = useLocation();
  const first = useRef(true);
  useLayoutEffect(() => {
    if (first.current) { first.current = false; return; }
    if (!richOn()) return;
    const el = document.querySelector("main");
    el?.animate?.(
      [{ opacity: 0, transform: "translateY(10px)" }, { opacity: 1, transform: "none" }],
      { duration: 240, easing: "cubic-bezier(.2,.8,.2,1)" },
    );
  }, [pathname]);
  return null;
}

function ConnectivityToasts() {
  const s = useSyncStatus();
  const prev = useRef({ online: s.online, pending: s.pending, ready: false });
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  useEffect(() => {
    const p = prev.current;
    if (!p.ready) { p.ready = true; p.online = s.online; p.pending = s.pending; return; }
    if (timer.current) clearTimeout(timer.current);

    if (p.online && !s.online) {
      toast("You're offline", {
        id: "net",
        description: "Everything is saved on this device and will sync automatically.",
        duration: 5000,
      });
    } else if (!p.online && s.online) {
      if (s.pending > 0) {
        toast.loading(`Back online — syncing ${s.pending} change${s.pending === 1 ? "" : "s"}…`, { id: "net", description: "Sending your work to the shop database.", duration: Infinity });
        timer.current = setTimeout(() => toast.dismiss("net"), 20000);
      } else {
        toast.success("Back online", { id: "net", description: undefined, duration: 2000 });
      }
    } else if (s.online && s.pending === 0 && p.pending > 0) {
      toast.success("All changes synced", { id: "net", description: "Every device now sees your latest changes.", duration: 3000 });
    }
    p.online = s.online;
    p.pending = s.pending;
    return () => { if (timer.current) clearTimeout(timer.current); };
  }, [s.online, s.pending]);

  return null;
}

export function AppExtras() {
  useEffect(() => { startAutoBackup(); }, []);
  return (
    <>
      <style>{FEEL_CSS}</style>
      <NativeFeel />
      <RouteTransition />
      <ConnectivityToasts />
      <PairPrinterDialog />
    </>
  );
}