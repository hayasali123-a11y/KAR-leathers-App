import { useEffect, useState } from "react";

const RICH_KEY = "cds.fx.rich";
const SOUND_KEY = "cds.fx.sound";

type Flags = { rich: boolean; sound: boolean };

function read(): Flags {
  if (typeof window === "undefined") return { rich: true, sound: false };
  const rich = window.localStorage.getItem(RICH_KEY);
  const sound = window.localStorage.getItem(SOUND_KEY);
  return {
    rich: rich === null ? true : rich === "1",
    sound: sound === "1",
  };
}

let flags: Flags = read();
const listeners = new Set<(f: Flags) => void>();

function emit() {
  flags = { ...flags };
  listeners.forEach((l) => l(flags));
}

export function getEffects(): Flags {
  return flags;
}

export function setRichEffects(on: boolean) {
  flags.rich = on;
  try { window.localStorage.setItem(RICH_KEY, on ? "1" : "0"); } catch { /* ignore */ }
  emit();
}

export function setSoundEnabled(on: boolean) {
  flags.sound = on;
  try { window.localStorage.setItem(SOUND_KEY, on ? "1" : "0"); } catch { /* ignore */ }
  emit();
}

/** True when the user prefers reduced motion — rich effects are suppressed. */
export function prefersReducedMotion() {
  if (typeof window === "undefined" || !window.matchMedia) return false;
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

export function useEffectsFlags() {
  const [f, setF] = useState<Flags>(flags);
  useEffect(() => {
    // re-sync in case another tab/component changed it before mount
    setF(flags);
    listeners.add(setF);
    return () => { listeners.delete(setF); };
  }, []);
  const reduced = typeof window !== "undefined" && prefersReducedMotion();
  return { rich: f.rich && !reduced, richSetting: f.rich, sound: f.sound };
}

/** Convenience: is rich mode on right now (non-reactive). */
export function richOn() {
  return flags.rich && !prefersReducedMotion();
}

/* ---------------------------------------------------------------- sound ---- */

let ctx: AudioContext | null = null;
function audio(): AudioContext | null {
  if (typeof window === "undefined") return null;
  try {
    const Ctor = window.AudioContext || (window as any).webkitAudioContext;
    if (!Ctor) return null;
    ctx = ctx ?? new Ctor();
    if (ctx.state === "suspended") void ctx.resume();
    return ctx;
  } catch { return null; }
}

function tone(freq: number, dur: number, gain: number, type: OscillatorType = "sine", delay = 0) {
  const a = audio();
  if (!a) return;
  const osc = a.createOscillator();
  const g = a.createGain();
  osc.type = type;
  osc.frequency.value = freq;
  const t0 = a.currentTime + delay;
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(gain, t0 + 0.012);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(g).connect(a.destination);
  osc.start(t0);
  osc.stop(t0 + dur + 0.05);
}

/** Two-note chime — payment confirmation. */
export function playChime() {
  if (!flags.sound) return;
  tone(784, 0.18, 0.09, "sine", 0);
  tone(1175, 0.32, 0.07, "sine", 0.12);
}

/** Soft click — button press. */
export function playClick() {
  if (!flags.sound) return;
  tone(320, 0.045, 0.035, "triangle");
}

export function vibrate(pattern: number | number[]) {
  if (!flags.sound) return;
  try { navigator.vibrate?.(pattern); } catch { /* ignore */ }
}

/** Payment received feedback. */
export function feedbackPaid() {
  playChime();
  vibrate([18, 40, 26]);
}

/** Low-stock alert feedback. */
export function feedbackLowStock() {
  vibrate([12, 60, 12]);
}
