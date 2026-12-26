// Universal printer driver: browser print (works everywhere) + optional
// ESC/POS over Web Bluetooth / Web USB / Web Serial. Settings persist in
// localStorage. Falls back gracefully.

import { runPairing } from "./pair-flow";

export type PrinterKind = "browser" | "bluetooth" | "usb" | "serial";
export type PaperWidth = 58 | 80;

export type PrinterSettings = {
  kind: PrinterKind;
  paper: PaperWidth;
  /**
   * "graphics" (default): the receipt is drawn as an image, so the logo, the ₹ sign
   * and any language (Urdu, Tamil, Hindi…) print correctly on thermal printers.
   * "text": classic ESC/POS text — fastest, but ASCII only and no logo.
   */
  mode?: "graphics" | "text";
  /** Override printable dots per line (default 384 for 58 mm, 576 for 80 mm). */
  dots?: number;
  autoPrintToken: boolean; // print on served/completed
  deviceLabel?: string;
  // stored device hints (browsers still require a user gesture to reconnect)
  bt?: { name?: string };
  usb?: { vendorId?: number; productId?: number };
  serial?: { usbVendorId?: number; usbProductId?: number; baudRate?: number };
};

const KEY = "cds.printer.settings.v1";

const defaults: PrinterSettings = {
  kind: "browser",
  paper: 80,
  mode: "graphics",
  autoPrintToken: true,
};

export function getSettings(): PrinterSettings {
  if (typeof window === "undefined") return defaults;
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return defaults;
    return { ...defaults, ...JSON.parse(raw) };
  } catch { return defaults; }
}

export function saveSettings(s: Partial<PrinterSettings>) {
  const next = { ...getSettings(), ...s };
  localStorage.setItem(KEY, JSON.stringify(next));
  return next;
}

// ---------- ESC/POS encoder ----------
const ESC = 0x1b, GS = 0x1d, LF = 0x0a;
const enc = new TextEncoder();

class Enc {
  private chunks: Uint8Array[] = [];
  raw(b: number[] | Uint8Array) { this.chunks.push(b instanceof Uint8Array ? b : new Uint8Array(b)); return this; }
  init() { return this.raw([ESC, 0x40]); }
  align(a: "left" | "center" | "right") { return this.raw([ESC, 0x61, a === "left" ? 0 : a === "center" ? 1 : 2]); }
  bold(on: boolean) { return this.raw([ESC, 0x45, on ? 1 : 0]); }
  size(w: 0 | 1, h: 0 | 1) { return this.raw([GS, 0x21, ((w & 1) << 4) | (h & 1)]); }
  text(s: string) { this.chunks.push(enc.encode(s)); return this; }
  line(s = "") { return this.text(s).raw([LF]); }
  feed(n = 1) { return this.raw([ESC, 0x64, n]); }
  cut() { return this.raw([GS, 0x56, 0x00]); }
  build(): Uint8Array {
    const total = this.chunks.reduce((a, c) => a + c.byteLength, 0);
    const out = new Uint8Array(total); let o = 0;
    for (const c of this.chunks) { out.set(c, o); o += c.byteLength; }
    return out;
  }
}

// Slot text into a fixed-width line: left-right justify
function row(left: string, right: string, width: number) {
  const l = left.slice(0, Math.max(0, width - right.length - 1));
  const pad = Math.max(1, width - l.length - right.length);
  return l + " ".repeat(pad) + right;
}

export type Line =
  | { t: "title"; text: string }
  | { t: "sub"; text: string }
  | { t: "text"; text: string; align?: "left" | "center" | "right"; bold?: boolean }
  | { t: "big"; text: string }
  | { t: "logo"; url?: string }
  | { t: "qr"; data: string; caption?: string }
  | { t: "sep" }
  | { t: "rule" }
  | { t: "kv"; k: string; v: string; bold?: boolean }
  /** aligned invoice line item */
  | { t: "item"; name: string; qty: string; rate: string; amount: string }
  /** column header for the item table */
  | { t: "cols" }
  /** emphasised grand total */
  | { t: "total"; k: string; v: string }
  | { t: "feed"; n?: number };

export type TicketDoc = { title?: string; lines: Line[] };

// Thermal printers only have a tiny built-in character set (CP437). Sending UTF-8
// such as "₹" makes them print its raw bytes as "Γé╣". In text mode we convert
// everything to plain ASCII first (and measure column widths on the converted text).
const ASCII_MAP: Record<string, string> = {
  "₹": "Rs.", "★": "*", "☆": "*", "•": "*", "×": "x", "–": "-", "—": "-",
  "‘": "'", "’": "'", "“": '"', "”": '"', "…": "...", "\u00a0": " ",
};
export function toAscii(s: string): string {
  return s.replace(/[^\x00-\x7f]/g, (ch) =>
    ASCII_MAP[ch] ?? ch.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^\x00-\x7f]/g, "?"));
}
const TEXT_KEYS = ["text", "k", "v", "name", "qty", "rate", "amount", "caption"] as const;
function asciiLine(l: Line): Line {
  const o: any = { ...l };
  for (const k of TEXT_KEYS) if (typeof o[k] === "string") o[k] = toAscii(o[k]);
  return o as Line;
}

export function encodeEscPos(doc: TicketDoc, paper: PaperWidth): Uint8Array {
  const w = paper === 58 ? 32 : 48;
  const e = new Enc().init().align("center");
  for (const l of doc.lines.map(asciiLine)) {
    switch (l.t) {
      case "title": e.bold(true).size(1, 1).line(l.text).size(0, 0).bold(false); break;
      case "big": e.size(1, 1).bold(true).line(l.text).bold(false).size(0, 0); break;
      case "sub": e.line(l.text); break;
      case "text": e.align(l.align ?? "left").bold(!!l.bold).line(l.text).bold(false).align("center"); break;
      case "logo": break;
      case "qr":
        e.align("center").raw(escposQr(l.data));
        if (l.caption) e.line(l.caption);
        break;
      case "sep": e.align("left").line("-".repeat(w)).align("center"); break;
      case "rule": e.align("left").line("=".repeat(w)).align("center"); break;
      case "kv": e.align("left").bold(!!l.bold).line(row(l.k, l.v, w)).bold(false).align("center"); break;
      case "cols":
        e.align("left").line(row("ITEM", "QTY x RATE     AMOUNT".slice(-Math.min(24, w - 6)), w)).align("center");
        break;
      case "item":
        e.align("left").line(l.name.slice(0, w));
        e.line(row(`  ${l.qty} x ${l.rate}`, l.amount, w)).align("center");
        break;
      case "total":
        e.align("left").bold(true).size(0, 1).line(row(l.k, l.v, Math.floor(w))).size(0, 0).bold(false).align("center");
        break;
      case "feed": e.feed(l.n ?? 1); break;
    }
  }
  return e.feed(3).cut().build();
}

// ---------- ESC/POS native QR (GS ( k) ----------
function escposQr(data: string, moduleSize = 6): Uint8Array {
  const bytes = enc.encode(data);
  const len = bytes.byteLength + 3;
  const pL = len & 0xff, pH = (len >> 8) & 0xff;
  const out: number[] = [
    GS, 0x28, 0x6b, 0x04, 0x00, 0x31, 0x41, 0x32, 0x00,           // model 2
    GS, 0x28, 0x6b, 0x03, 0x00, 0x31, 0x43, moduleSize,           // module size
    GS, 0x28, 0x6b, 0x03, 0x00, 0x31, 0x45, 0x31,                 // error correction M
    GS, 0x28, 0x6b, pL, pH, 0x31, 0x50, 0x30,                     // store data
    ...Array.from(bytes),
    GS, 0x28, 0x6b, 0x03, 0x00, 0x31, 0x51, 0x30,                 // print
    LF,
  ];
  return new Uint8Array(out);
}

// ---------- HTML fallback (browser print) ----------
import logoAsset from "@/assets/cds-logo-v2.jpg.asset.json";
export const BRAND_PRINT_LOGO = logoAsset.url;

export function docToHtml(doc: TicketDoc, paper: PaperWidth, qrMap: Record<string, string> = {}): string {
  const width = paper === 58 ? "58mm" : "80mm";
  const body = doc.lines.map((l) => {
    switch (l.t) {
      case "title": return `<div class="ttl">${escapeHtml(l.text)}</div>`;
      case "big": return `<div class="big">${escapeHtml(l.text)}</div>`;
      case "sub": return `<div class="sub">${escapeHtml(l.text)}</div>`;
      case "text": return `<div class="tx" style="text-align:${l.align ?? "left"};font-weight:${l.bold ? 700 : 400}">${escapeHtml(l.text)}</div>`;
      case "logo": return `<div class="logo"><img src="${escapeHtml(l.url ?? BRAND_PRINT_LOGO)}" alt="" /></div>`;
      case "qr": {
        const src = qrMap[l.data];
        if (!src) return "";
        return `<div class="qr"><img src="${escapeHtml(src)}" alt="Payment QR" />${l.caption ? `<div class="sub">${escapeHtml(l.caption)}</div>` : ""}</div>`;
      }
      case "sep": return `<div class="sep"></div>`;
      case "rule": return `<div class="rule"></div>`;
      case "cols": return `<div class="cols"><span>Item</span><span>Qty × Rate</span><span>Amount</span></div>`;
      case "item":
        return `<div class="item"><span class="nm">${escapeHtml(l.name)}</span><span class="qr2">${escapeHtml(l.qty)} × ${escapeHtml(l.rate)}</span><span class="am">${escapeHtml(l.amount)}</span></div>`;
      case "total": return `<div class="total"><span>${escapeHtml(l.k)}</span><span>${escapeHtml(l.v)}</span></div>`;
      case "kv": return `<div class="kv"${l.bold ? ' style="font-weight:700"' : ""}><span>${escapeHtml(l.k)}</span><span>${escapeHtml(l.v)}</span></div>`;
      case "feed": return `<div style="height:${(l.n ?? 1) * 6}px"></div>`;
    }
  }).join("");
  return `<html><head><title>${escapeHtml(doc.title ?? "Print")}</title>
    <style>
      @page { size: ${width} auto; margin: 4mm; }
      * { box-sizing: border-box; }
      body { font-family: ui-monospace, "SFMono-Regular", Menlo, Consolas, monospace; font-size: 12px; line-height: 1.35; color: #000; margin: 0; padding: 4px; -webkit-print-color-adjust: exact; print-color-adjust: exact; font-variant-numeric: tabular-nums; }
      .ttl { font-size: 17px; font-weight: 800; text-align: center; letter-spacing: 2px; text-transform: uppercase; }
      .big { font-size: 34px; font-weight: 800; text-align: center; margin: 4px 0; letter-spacing: 2px; }
      .sub { font-size: 11px; text-align: center; color: #222; }
      .tx { margin: 1px 0; white-space: pre-wrap; word-break: break-word; }
      .sep { border-top: 1px dashed #555; margin: 5px 0; }
      .rule { border-top: 2px solid #000; margin: 5px 0; }
      .logo { text-align:center; margin: 0 0 4px; }
      .logo img { width: 30mm; max-width: 60%; height: auto; filter: grayscale(1) contrast(1.2); }
      .kv { display:flex; justify-content:space-between; gap:8px; margin: 1px 0; }
      .kv span:last-child { text-align: right; white-space: nowrap; }
      .cols { display:grid; grid-template-columns: 1fr auto auto; gap: 6px; font-size: 10px; letter-spacing: .5px; text-transform: uppercase; font-weight: 700; border-bottom: 1px solid #000; padding-bottom: 2px; margin-bottom: 3px; }
      .cols span:nth-child(2), .cols span:last-child { text-align: right; }
      .item { display:grid; grid-template-columns: 1fr auto; gap: 2px 8px; margin: 2px 0; }
      .item .nm { grid-column: 1 / -1; font-weight: 600; word-break: break-word; }
      .item .qr2 { color:#333; font-size: 11px; }
      .item .am { text-align: right; white-space: nowrap; font-weight: 600; }
      .total { display:flex; justify-content:space-between; gap:8px; font-size: 15px; font-weight: 800; margin: 4px 0; padding: 3px 0; border-top: 1px solid #000; border-bottom: 1px solid #000; }
      .qr { text-align:center; margin: 6px 0 2px; }
      .qr img { width: 36mm; max-width: 100%; height: auto; image-rendering: pixelated; }
    </style></head><body>${body}</body></html>`;
}

function escapeHtml(s: string) { return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c] as string)); }

/**
 * Browser fallback printing.
 * Uses a hidden same-origin iframe (works inside previews, installed PWAs and
 * mobile browsers where window.open popups are blocked). Falls back to a popup
 * only if the iframe route is unavailable.
 */
function printHtml(html: string) {
  try {
    const prev = document.getElementById("cds-print-frame");
    if (prev) prev.remove();
    const frame = document.createElement("iframe");
    frame.id = "cds-print-frame";
    frame.setAttribute("aria-hidden", "true");
    frame.style.cssText = "position:fixed;right:0;bottom:0;width:0;height:0;border:0;visibility:hidden;";
    document.body.appendChild(frame);
    const doc = frame.contentDocument;
    if (!doc) throw new Error("no iframe document");
    doc.open();
    doc.write(html);
    doc.close();
    const run = () => {
      try {
        frame.contentWindow?.focus();
        frame.contentWindow?.print();
      } catch (e) {
        console.warn("[printer] iframe print failed", e);
      }
      setTimeout(() => frame.remove(), 60000);
    };
    // Give the iframe a tick to lay out (images/fonts) before printing.
    if (frame.contentWindow?.document.readyState === "complete") setTimeout(run, 120);
    else frame.onload = () => setTimeout(run, 120);
  } catch (e) {
    console.warn("[printer] falling back to popup print", e);
    const w = window.open("", "PRINT", "height=700,width=420");
    if (!w) { alert("Printing was blocked by the browser. Allow popups, or install the app and try again."); return; }
    w.document.write(html);
    w.document.close(); w.focus();
    setTimeout(() => { w.print(); setTimeout(() => w.close(), 500); }, 150);
  }
}


// ---------- Device drivers ----------
const nav: any = typeof navigator !== "undefined" ? navigator : {};

export const capabilities = {
  bluetooth: typeof navigator !== "undefined" && "bluetooth" in nav,
  usb: typeof navigator !== "undefined" && "usb" in nav,
  serial: typeof navigator !== "undefined" && "serial" in nav,
};

// Cached open handles per session (reconnect otherwise requires a user gesture)
let btCharacteristic: any | null = null;
let usbDevice: any | null = null;
let serialPort: any | null = null;

async function writeChunks(bytes: Uint8Array, write: (chunk: Uint8Array) => Promise<void>, chunkSize = 180, delayMs = 0) {
  for (let i = 0; i < bytes.byteLength; i += chunkSize) {
    await write(bytes.slice(i, i + chunkSize));
    if (delayMs) await new Promise((r) => setTimeout(r, delayMs));
  }
}

// ---- Bluetooth ----
const BLE_PRINTER_SERVICES: (number | string)[] = [
  0x18f0, 0xffe0, 0xffe5, 0xfff0, 0xff00, 0xff12, 0xae30, 0xaf30, 0xfee7, 0xfe59, 0xa000, 0xffb0,
  "000018f0-0000-1000-8000-00805f9b34fb",
  "49535343-fe7d-4ae5-8fa9-9fafd205e455", // ISSC / Microchip
  "e7810a71-73ae-499d-8c15-faa9aef0c3f2",
  "bef8d6c9-9c21-4c9e-b632-bd58c1009f9f",
  "38eb4a80-c570-11e3-9507-0002a5d5c51b",
  "0000ffe0-0000-1000-8000-00805f9b34fb",
  "0000fff0-0000-1000-8000-00805f9b34fb",
  "0000ff00-0000-1000-8000-00805f9b34fb",
  "0000ae30-0000-1000-8000-00805f9b34fb",
  "0000af30-0000-1000-8000-00805f9b34fb",
];
/** Shows the animated pairing dialog; the browser's own device list opens when the user taps Search. */
export function pairBluetooth(): Promise<{ name: string }> {
  return runPairing("bluetooth", (step) => pairBluetoothRaw(step));
}

async function pairBluetoothRaw(step?: (p: "connecting") => void): Promise<{ name: string }> {
  if (!capabilities.bluetooth) throw new Error("Web Bluetooth is not supported in this browser. Use Chrome on Android.");
  // Most ESC/POS printers advertise a proprietary "printer" service. We ask
  // for any device and accept common vendor UUIDs.
  const device = await nav.bluetooth.requestDevice({
    acceptAllDevices: true,
    // The browser only lets us see services that are listed here, so list every service the
    // common receipt printers use (otherwise the printer connects but "has nothing to write to").
    optionalServices: BLE_PRINTER_SERVICES,
  });
  step?.("connecting");
  const server = await device.gatt.connect();
  btCharacteristic = await findWritable(server);
  if (!btCharacteristic) throw new Error("No writable characteristic on device");
  return { name: device.name || "Bluetooth printer" };
}

/** Find the characteristic we can write print data to. */
async function findWritable(server: any) {
  const services = await server.getPrimaryServices();
  for (const svc of services) {
    const chars = await svc.getCharacteristics();
    const writable = chars.find((c: any) => c.properties.write || c.properties.writeWithoutResponse);
    if (writable) return writable;
  }
  return null;
}

/** Reconnect quietly if the printer was switched off/on since last time; only ask to pair if that fails. */
async function ensureBluetooth() {
  const dev = btCharacteristic?.service?.device;
  if (dev?.gatt && !dev.gatt.connected) {
    try {
      btCharacteristic = await findWritable(await dev.gatt.connect());
    } catch { btCharacteristic = null; }
  }
  if (!btCharacteristic) await pairBluetooth();
}

async function bluetoothWrite(bytes: Uint8Array, delayMs = 0) {
  await ensureBluetooth();
  const ch = btCharacteristic!;
  await writeChunks(bytes, async (c) => {
    if (ch.properties.writeWithoutResponse) await ch.writeValueWithoutResponse(c);
    else await ch.writeValue(c);
  }, 180, delayMs);
}

// ---- USB ----
export function pairUsb(): Promise<{ name: string; vendorId: number; productId: number }> {
  return runPairing("usb", (step) => pairUsbRaw(step));
}

async function pairUsbRaw(step?: (p: "connecting") => void): Promise<{ name: string; vendorId: number; productId: number }> {
  if (!capabilities.usb) throw new Error("Web USB is not supported in this browser.");
  const device = await nav.usb.requestDevice({ filters: [] });
  step?.("connecting");
  await device.open();
  if (device.configuration === null) await device.selectConfiguration(1);
  await device.claimInterface(device.configuration.interfaces[0].interfaceNumber);
  usbDevice = device;
  return { name: device.productName || "USB printer", vendorId: device.vendorId, productId: device.productId };
}

async function usbWrite(bytes: Uint8Array) {
  if (!usbDevice) await pairUsb();
  const d = usbDevice!;
  const iface = d.configuration.interfaces[0];
  const outEp = iface.alternates[0].endpoints.find((e: any) => e.direction === "out");
  await writeChunks(bytes, async (c) => { await d.transferOut(outEp.endpointNumber, c); });
}

// ---- Serial ----
export function pairSerial(): Promise<{ name: string }> {
  return runPairing("serial", (step) => pairSerialRaw(step));
}

async function pairSerialRaw(step?: (p: "connecting") => void): Promise<{ name: string }> {
  if (!capabilities.serial) throw new Error("Web Serial is not supported in this browser.");
  const port = await nav.serial.requestPort();
  step?.("connecting");
  await port.open({ baudRate: 9600 });
  serialPort = port;
  const info = port.getInfo?.() ?? {};
  return { name: info.usbVendorId ? `Serial ${info.usbVendorId.toString(16)}` : "Serial printer" };
}

async function serialWrite(bytes: Uint8Array) {
  if (!serialPort) await pairSerial();
  const writer = serialPort.writable.getWriter();
  try { await writer.write(bytes); } finally { writer.releaseLock(); }
}

// ---------- Encoding for thermal devices ----------
/**
 * Graphic mode draws the receipt as an image (logo + any language + ₹).
 * If that fails for any reason we fall back to plain-ASCII text so a print is never lost.
 */
async function encodeForDevice(doc: TicketDoc, s: PrinterSettings): Promise<{ bytes: Uint8Array; graphic: boolean }> {
  if ((s.mode ?? "graphics") === "graphics") {
    try {
      const { encodeRasterEscPos, DOTS } = await import("./raster");
      return { bytes: await encodeRasterEscPos(doc, s.dots ?? DOTS[s.paper]), graphic: true };
    } catch (e) {
      console.warn("[printer] graphic mode failed, using text mode:", e);
    }
  }
  return { bytes: encodeEscPos(doc, s.paper), graphic: false };
}

// ---------- Public print API ----------
/**
 * Print a ticket. Pass `opts.target` to override the saved printer for this
 * one job (used by the "print to…" picker so any receipt can go to any
 * printer from anywhere in the app). If a thermal printer cannot be reached an
 * error explaining what to do is thrown (nothing is silently sent to the browser).
 */
export async function print(doc: TicketDoc, opts?: { target?: PrinterKind; paper?: PaperWidth }): Promise<{ via: PrinterKind }> {
  const saved = getSettings();
  const s = { ...saved, kind: opts?.target ?? saved.kind, paper: opts?.paper ?? saved.paper };
  try {
    if (s.kind === "bluetooth" || s.kind === "usb" || s.kind === "serial") {
      const { bytes, graphic } = await encodeForDevice(doc, s);
      if (s.kind === "bluetooth") await bluetoothWrite(bytes, graphic ? 12 : 0); // pace big images for small BLE buffers
      else if (s.kind === "usb") await usbWrite(bytes);
      else await serialWrite(bytes);
      return { via: s.kind };
    }
  } catch (e: any) {
    console.warn("[printer] device print failed:", e);
    // Thermal printer chosen: tell the person what is wrong instead of silently opening the
    // browser's print dialog. (Choose "Browser" in the printer menu to print that way.)
    const why = /cancel/i.test(String(e?.message)) ? "pairing was cancelled" : (e?.message || "it could not be reached");
    throw new Error(`Printer not connected — ${why}. Switch it on, then go to Settings → Printer and tap Pair.`);
  }
  const qrMap: Record<string, string> = {};
  const qrLines = doc.lines.filter((l): l is Extract<Line, { t: "qr" }> => l.t === "qr");
  if (qrLines.length) {
    try {
      const QR = await import("qrcode");
      for (const l of qrLines) {
        qrMap[l.data] = await QR.toDataURL(l.data, { margin: 0, width: 320, errorCorrectionLevel: "M" });
      }
    } catch (e) { console.warn("[printer] QR render failed", e); }
  }
  printHtml(docToHtml(doc, s.paper, qrMap));
  return { via: "browser" };
}

/**
 * Print several tickets in one go (multi-select printing).
 * Thermal drivers stream one after another; the browser driver merges them
 * into a single document with page breaks so one dialog prints them all.
 */
export async function printMany(docs: TicketDoc[], opts?: { target?: PrinterKind; paper?: PaperWidth }): Promise<{ via: PrinterKind; count: number }> {
  if (!docs.length) return { via: "browser", count: 0 };
  const saved = getSettings();
  const kind = opts?.target ?? saved.kind;
  const paper = opts?.paper ?? saved.paper;
  if (kind !== "browser") {
    let via: PrinterKind = kind;
    for (const d of docs) {
      const r = await print(d, { target: kind, paper });
      via = r.via;
      if (via === "browser") break; // fell back; finish through the merged HTML path
    }
    if (via !== "browser") return { via, count: docs.length };
  }
  const qrMap: Record<string, string> = {};
  const qrLines = docs.flatMap((d) => d.lines).filter((l): l is Extract<Line, { t: "qr" }> => l.t === "qr");
  if (qrLines.length) {
    try {
      const QR = await import("qrcode");
      for (const l of qrLines) qrMap[l.data] = await QR.toDataURL(l.data, { margin: 0, width: 320, errorCorrectionLevel: "M" });
    } catch (e) { console.warn("[printer] QR render failed", e); }
  }
  const pages = docs.map((d, i) => {
    const html = docToHtml(d, paper, qrMap);
    const body = html.slice(html.indexOf("<body>") + 6, html.lastIndexOf("</body>"));
    return `<div class="page"${i ? ' style="break-before:page;page-break-before:always"' : ""}>${body}</div>`;
  }).join("");
  const shell = docToHtml({ title: `${docs.length} receipts`, lines: [] }, paper, {});
  printHtml(shell.replace("<body></body>", `<body>${pages}</body>`));
  return { via: "browser", count: docs.length };
}

export async function testPrint() {
  return print({
    title: "Test",
    lines: [
      { t: "logo" },
      { t: "title", text: "CDS CHISTY" },
      { t: "sub", text: new Date().toLocaleString() },
      { t: "sep" },
      { t: "text", text: "Printer test page", align: "center" },
      { t: "kv", k: "Paper", v: `${getSettings().paper}mm` },
      { t: "kv", k: "Driver", v: getSettings().kind },
      { t: "kv", k: "Mode", v: getSettings().mode ?? "graphics" },
      { t: "kv", k: "Rupee test", v: "₹1,234.50", bold: true },
      { t: "text", text: "شکریہ · நன்றி · धन्यवाद", align: "center" },
      { t: "sep" },
      { t: "text", text: "If you can read this, printing works.", align: "center" },
    ],
  });
}