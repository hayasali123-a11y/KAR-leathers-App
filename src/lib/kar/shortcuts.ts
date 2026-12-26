/** Keyboard shortcuts shared by the KAR screens. */
import { useEffect, useRef } from "react";
import { addDays, addMonths, todayISO } from "./dates";

export const MONTH_STEP_EVENT = "kar:month-step";

/** G then key: go to a screen. The key is shown next to each screen in the sidebar. */
export const PAGE_SHORTCUTS: Record<string, string> = {
  dashboard: "D",
  lots: "L",
  soaking: "S",
  batches: "B",
  "day-report": "R",
  "process-sheets": "P",
  receipts: "C",
  issues: "M",
  stock: "K",
  fifo: "F",
  shortages: "H",
  usage: "U",
  form12: "1",
  attendance: "2",
  payroll: "3",
  form15: "4",
  form25: "5",
  "factory-settings": "6",
  masters: "T",
  backup: "A",
};

const PAGE_BY_SHORTCUT: Record<string, string> = Object.fromEntries(
  Object.entries(PAGE_SHORTCUTS).map(([page, key]) => [key.toLowerCase(), page]),
);

export function pageByShortcut(key: string): string | undefined {
  return PAGE_BY_SHORTCUT[String(key || "").toLowerCase()];
}

/** True when a modal dialog is open (Modal sets data-kar-modal="open"). */
export function modalOpen(): boolean {
  return typeof document !== "undefined" && !!document.querySelector('[data-kar-modal="open"]');
}

/** True when the key press belongs to a text field, select or editable area. */
export function isTypingTarget(e: KeyboardEvent): boolean {
  const t = e.target as HTMLElement | null;
  if (!t) return false;
  const tag = t.tagName;
  return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || t.isContentEditable;
}

/** Time of the last G press; the app shell uses G + key to open a screen. */
let gAt = 0;

/** Subscribe to hotkeys; typing in a field or holding Ctrl/Meta cancels the handler. G sequences stay with the app shell. */
export function onHotkeys(handler: (e: KeyboardEvent) => void): () => void {
  const fn = (e: KeyboardEvent) => {
    if (isTypingTarget(e) || e.ctrlKey || e.metaKey) return;
    if (!e.altKey && !e.shiftKey && e.key.toLowerCase() === "g") {
      gAt = Date.now();
      return;
    }
    if (Date.now() - gAt < 1500) {
      gAt = 0;
      return;
    }
    handler(e);
  };
  window.addEventListener("keydown", fn);
  return () => window.removeEventListener("keydown", fn);
}

/** Move the selected month on every screen that uses the month picker. */
export function stepMonth(delta: number) {
  window.dispatchEvent(new CustomEvent(MONTH_STEP_EVENT, { detail: delta }));
}

export function nextMonth(month: string, delta: number): string {
  return addMonths(month, delta);
}

/** E = download the CSV of the current screen (when it has one). */
export function useExportKey(fn: () => void, enabled = true) {
  const ref = useRef(fn);
  ref.current = fn;
  useEffect(() => {
    if (!enabled) return;
    return onHotkeys((e) => {
      if (e.altKey || e.shiftKey || modalOpen()) return;
      if (e.key.toLowerCase() === "e") {
        e.preventDefault();
        ref.current();
      }
    });
  }, [enabled]);
}

/** N = start a new entry (clears the form / opens the editor) when no dialog is open. */
export function useNewKey(fn: () => void, enabled = true) {
  const ref = useRef(fn);
  ref.current = fn;
  useEffect(() => {
    if (!enabled) return;
    return onHotkeys((e) => {
      if (e.altKey || e.shiftKey || modalOpen()) return;
      if (e.key.toLowerCase() === "n") {
        e.preventDefault();
        ref.current();
      }
    });
  }, [enabled]);
}

/** 1…9 = switch tabs on the screen (Stock Ledger, Masters, Day Report, Attendance, Form 15). */
export function useTabKeys(keys: string[], setTab: (key: string) => void) {
  const sig = keys.join("|");
  useEffect(() => {
    return onHotkeys((e) => {
      if (e.altKey || e.shiftKey || modalOpen()) return;
      if (!/^[1-9]$/.test(e.key)) return;
      const i = Number(e.key) - 1;
      if (i < keys.length) {
        e.preventDefault();
        setTab(keys[i]);
      }
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sig, setTab]);
}

/** ←/→ = previous/next day, T = today, on screens with a working date. */
export function useDateKeys(date: string, onChange: (date: string) => void, enabled = true) {
  useEffect(() => {
    if (!enabled) return;
    return onHotkeys((e) => {
      if (e.altKey || e.shiftKey || modalOpen()) return;
      if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
        e.preventDefault();
        onChange(addDays(date || todayISO(), e.key === "ArrowRight" ? 1 : -1));
      } else if (e.key.toLowerCase() === "t") {
        e.preventDefault();
        onChange(todayISO());
      }
    });
  }, [date, onChange, enabled]);
}

export const SHORTCUTS: { keys: string; action: string }[] = [
  { keys: "?", action: "Open / close this shortcut list" },
  { keys: "G  then  key", action: "Go to any screen — the key is shown next to each screen in the sidebar" },
  { keys: "Alt + 1 … 9", action: "Go to the first nine screens (sidebar order)" },
  { keys: "[  /  ]", action: "Previous month / next month" },
  { keys: "P", action: "Print the current sheet on every screen" },
  { keys: "E", action: "Export CSV on every screen that has a CSV button" },
  { keys: "N", action: "New entry (Batch Entry, Lot Register, Soaking Log, Receipts, Manual Issues, Form 12)" },
  { keys: "1 … 9", action: "Switch tabs (Stock Ledger 1–4, Masters 1–8, Day Report 1–2, Attendance 1–2, Form 15 1–2)" },
  { keys: "←  /  →", action: "Previous / next day (Dashboard, Day Report, FIFO, Shortages, Usage); Process Sheets: previous / next batch" },
  { keys: "↑  /  ↓", action: "Process Sheets: previous / next soaking date" },
  { keys: "T", action: "Today (Dashboard, Day Report, FIFO, Shortages, Usage)" },
  { keys: "S", action: "Batch Entry: show / hide separated (split) batches" },
  { keys: "O", action: "Stock Ledger: open Opening stock" },
  { keys: "J", action: "Backup & Admin: download JSON backup" },
  { keys: "Esc", action: "Close an open dialog" },
];
