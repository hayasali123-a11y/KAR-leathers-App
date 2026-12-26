// Graphic (bitmap) receipt renderer for ESC/POS thermal printers.
//
// Why this exists: thermal printers only know a tiny built-in character set
// (usually CP437). Anything outside plain ASCII — the ₹ sign, Urdu / Tamil /
// Hindi text, the logo — comes out as garbage or is skipped. Instead of sending
// text, we draw the whole receipt on a canvas with real fonts, convert it to a
// 1-bit image and send it with the standard "GS v 0" raster command. What you
// see in the canvas is exactly what the printer prints.

import type { Line, PaperWidth, TicketDoc } from "./printer";
import logoAsset from "@/assets/cds-logo-v2.jpg.asset.json";

const ESC = 0x1b;
const GS = 0x1d;

/** Printable dots per line at 203 dpi. */
export const DOTS: Record<PaperWidth, number> = { 58: 384, 80: 576 };

// Font stack: Latin first, then explicit script fonts, then the platform's own
// fallback (Android / Windows / iOS all ship Tamil, Devanagari and Arabic fonts).
const FONT = [
  '"Noto Sans"', '"Noto Sans Tamil"', '"Noto Naskh Arabic"', '"Noto Sans Devanagari"',
  '"Nirmala UI"', '"Segoe UI"', "system-ui", "-apple-system", "Roboto", "Arial", "sans-serif",
].join(", ");

const RTL_RE = /[\u0590-\u08FF\uFB1D-\uFDFF\uFE70-\uFEFF]/;

/** Ink darkness: pixels darker than this become black. Raise for bolder print. */
const THRESHOLD = 175;

type Prepared = {
  logo: HTMLCanvasElement | null;
  qr: Map<string, { size: number; get: (r: number, c: number) => boolean }>;
};

// ---------------------------------------------------------------- logo ----

const logoCache = new Map<string, HTMLCanvasElement | null>();

function loadImage(url: string, timeoutMs = 5000): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    const timer = setTimeout(() => resolve(null), timeoutMs);
    img.onload = () => { clearTimeout(timer); resolve(img); };
    img.onerror = () => { clearTimeout(timer); resolve(null); };
    img.src = url;
  });
}

/** Scale the logo into a box and dither it to pure black/white (Floyd–Steinberg). */
async function prepareLogo(url: string, box: number): Promise<HTMLCanvasElement | null> {
  const key = `${url}@${box}`;
  if (logoCache.has(key)) return logoCache.get(key)!;
  const img = await loadImage(url);
  if (!img || !img.naturalWidth) { logoCache.set(key, null); return null; }

  const ratio = img.naturalWidth / img.naturalHeight;
  const w = ratio >= 1 ? box : Math.round(box * ratio);
  const h = ratio >= 1 ? Math.round(box / ratio) : box;
  const c = document.createElement("canvas");
  c.width = w; c.height = h;
  const ctx = c.getContext("2d", { willReadFrequently: true })!;
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, w, h);
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(img, 0, 0, w, h);

  const id = ctx.getImageData(0, 0, w, h);
  const px = id.data;
  const g = new Float32Array(w * h);
  let lo = 255, hi = 0;
  for (let i = 0; i < w * h; i++) {
    const v = 0.299 * px[i * 4] + 0.587 * px[i * 4 + 1] + 0.114 * px[i * 4 + 2];
    g[i] = v;
    if (v < lo) lo = v;
    if (v > hi) hi = v;
  }
  // stretch contrast so pale logos still print
  const span = Math.max(1, hi - lo);
  for (let i = 0; i < g.length; i++) g[i] = ((g[i] - lo) / span) * 255;

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      const old = g[i];
      const nu = old < 128 ? 0 : 255;
      const err = old - nu;
      g[i] = nu;
      if (x + 1 < w) g[i + 1] += (err * 7) / 16;
      if (y + 1 < h) {
        if (x > 0) g[i + w - 1] += (err * 3) / 16;
        g[i + w] += (err * 5) / 16;
        if (x + 1 < w) g[i + w + 1] += err / 16;
      }
    }
  }
  for (let i = 0; i < w * h; i++) {
    const v = g[i] < 128 ? 0 : 255;
    px[i * 4] = px[i * 4 + 1] = px[i * 4 + 2] = v;
    px[i * 4 + 3] = 255;
  }
  ctx.putImageData(id, 0, 0);
  logoCache.set(key, c);
  return c;
}

// ------------------------------------------------------------- prepare ----

async function prepare(doc: TicketDoc, W: number): Promise<Prepared> {
  const out: Prepared = { logo: null, qr: new Map() };

  const logoLine = doc.lines.find((l): l is Extract<Line, { t: "logo" }> => l.t === "logo");
  if (logoLine) {
    out.logo = await prepareLogo(logoLine.url ?? logoAsset.url, Math.round(W * 0.32));
  }

  const qrLines = doc.lines.filter((l): l is Extract<Line, { t: "qr" }> => l.t === "qr");
  if (qrLines.length) {
    try {
      const mod: any = await import("qrcode");
      const create = mod.create ?? mod.default?.create;
      for (const l of qrLines) {
        const q = create(l.data, { errorCorrectionLevel: "M" });
        out.qr.set(l.data, {
          size: q.modules.size,
          get: (r: number, c: number) => !!q.modules.get(r, c),
        });
      }
    } catch (e) {
      console.warn("[raster] QR generation failed", e);
    }
  }
  return out;
}

// --------------------------------------------------------------- paint ----

function wrap(ctx: CanvasRenderingContext2D, text: string, maxW: number): string[] {
  const lines: string[] = [];
  for (const para of text.split("\n")) {
    const words = para.split(/\s+/).filter(Boolean);
    let cur = "";
    for (const w of words) {
      const test = cur ? `${cur} ${w}` : w;
      if (ctx.measureText(test).width <= maxW) { cur = test; continue; }
      if (cur) lines.push(cur);
      if (ctx.measureText(w).width > maxW) {
        // single word wider than the paper: split by characters
        let chunk = "";
        for (const ch of Array.from(w)) {
          if (chunk && ctx.measureText(chunk + ch).width > maxW) { lines.push(chunk); chunk = ch; }
          else chunk += ch;
        }
        cur = chunk;
      } else cur = w;
    }
    lines.push(cur);
  }
  return lines;
}

/** Draws the ticket and returns the total height used. Safe to run twice (measure, then draw). */
function paint(ctx: CanvasRenderingContext2D, doc: TicketDoc, W: number, prep: Prepared): number {
  const PAD = 4;
  const inner = W - PAD * 2;
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, W, ctx.canvas.height);
  ctx.fillStyle = "#000";
  ctx.textBaseline = "alphabetic";
  let y = 6;

  const setFont = (px: number, bold = false) => { ctx.font = `${bold ? 700 : 400} ${px}px ${FONT}`; };
  const text = (s: string, x: number, base: number, align: CanvasTextAlign) => {
    ctx.direction = RTL_RE.test(s) ? "rtl" : "ltr";
    ctx.textAlign = align;
    ctx.fillText(s, x, base);
  };
  const xFor = (a: "left" | "center" | "right") => (a === "left" ? PAD : a === "center" ? W / 2 : W - PAD);
  const block = (s: string, px: number, bold: boolean, align: "left" | "center" | "right") => {
    setFont(px, bold);
    const lh = Math.round(px * 1.4);
    for (const ln of wrap(ctx, s, inner)) {
      text(ln, xFor(align), y + Math.round(px * 1.05), align);
      y += lh;
    }
  };
  /** Shrink a single line until it fits the paper (used for title / token number). */
  const fitted = (s: string, startPx: number, bold: boolean) => {
    let px = startPx;
    setFont(px, bold);
    while (px > 20 && ctx.measureText(s).width > inner) { px -= 2; setFont(px, bold); }
    const lh = Math.round(px * 1.3);
    for (const ln of wrap(ctx, s, inner)) {
      text(ln, W / 2, y + Math.round(px * 1.0), "center");
      y += lh;
    }
  };
  const dashes = () => {
    y += 6;
    for (let x = PAD; x < W - PAD; x += 10) ctx.fillRect(x, y, 6, 2);
    y += 10;
  };
  const solid = (h = 2) => { ctx.fillRect(0, y, W, h); y += h; };

  for (const l of doc.lines) {
    switch (l.t) {
      case "logo": {
        if (!prep.logo) break;
        y += 4;
        ctx.drawImage(prep.logo, Math.round((W - prep.logo.width) / 2), y);
        y += prep.logo.height + 8;
        break;
      }
      case "title": fitted(l.text, 36, true); break;
      case "big": y += 4; fitted(l.text, 84, true); y += 4; break;
      case "sub": block(l.text, 20, false, "center"); break;
      case "text": block(l.text, 22, !!l.bold, l.align ?? "left"); break;
      case "sep": dashes(); break;
      case "rule": y += 4; solid(2); y += 4; solid(2); y += 8; break;
      case "feed": y += (l.n ?? 1) * 14; break;

      case "kv": {
        const px = 22;
        setFont(px, !!l.bold);
        const lh = Math.round(px * 1.4);
        const base = Math.round(px * 1.05);
        const vW = ctx.measureText(l.v).width;
        if (vW > inner * 0.6) {
          text(l.k, PAD, y + base, "left"); y += lh;
          for (const ln of wrap(ctx, l.v, inner)) { text(ln, W - PAD, y + base, "right"); y += lh; }
        } else {
          wrap(ctx, l.k, inner - vW - 14).forEach((ln, i) => {
            text(ln, PAD, y + base, "left");
            if (i === 0) text(l.v, W - PAD, y + base, "right");
            y += lh;
          });
        }
        break;
      }

      case "cols": {
        setFont(18, true);
        const base = 20;
        const amountW = ctx.measureText("AMOUNT").width;
        text("ITEM", PAD, y + base, "left");
        text("QTY \u00d7 RATE", W - PAD - amountW - 22, y + base, "right");
        text("AMOUNT", W - PAD, y + base, "right");
        y += 26;
        solid(2);
        y += 4;
        break;
      }

      case "item": {
        block(l.name, 22, true, "left");
        setFont(20, false);
        const base = 21;
        text(`${l.qty} \u00d7 ${l.rate}`, PAD + 12, y + base, "left");
        setFont(22, true);
        text(l.amount, W - PAD, y + base, "right");
        y += 32;
        break;
      }

      case "total": {
        y += 4; solid(2); y += 6;
        let px = 32;
        setFont(px, true);
        while (px > 20 && ctx.measureText(l.k).width + ctx.measureText(l.v).width + 16 > inner) {
          px -= 2; setFont(px, true);
        }
        text(l.k, PAD, y + Math.round(px * 1.05), "left");
        text(l.v, W - PAD, y + Math.round(px * 1.05), "right");
        y += Math.round(px * 1.4) + 4;
        solid(2); y += 6;
        break;
      }

      case "qr": {
        const q = prep.qr.get(l.data);
        if (!q) break;
        const quiet = 2;
        const target = Math.min(Math.round(W * 0.55), 300);
        const scale = Math.max(2, Math.floor(target / (q.size + quiet * 2)));
        const full = (q.size + quiet * 2) * scale;
        const x0 = Math.round((W - full) / 2);
        y += 6;
        ctx.fillStyle = "#fff";
        ctx.fillRect(x0, y, full, full);
        ctx.fillStyle = "#000";
        for (let r = 0; r < q.size; r++) {
          for (let c = 0; c < q.size; c++) {
            if (q.get(r, c)) ctx.fillRect(x0 + (c + quiet) * scale, y + (r + quiet) * scale, scale, scale);
          }
        }
        y += full + 4;
        if (l.caption) block(l.caption, 20, false, "center");
        break;
      }
    }
  }
  return y + 10;
}

export async function renderTicketCanvas(doc: TicketDoc, dots: number): Promise<HTMLCanvasElement> {
  try { await (document as any).fonts?.ready; } catch { /* ignore */ }
  const prep = await prepare(doc, dots);

  // pass 1: measure on a scratch canvas
  const scratch = document.createElement("canvas");
  scratch.width = dots; scratch.height = 16;
  const height = Math.ceil(paint(scratch.getContext("2d")!, doc, dots, prep));

  // pass 2: draw on a canvas of exactly the right height
  const canvas = document.createElement("canvas");
  canvas.width = dots; canvas.height = Math.max(16, height);
  paint(canvas.getContext("2d", { willReadFrequently: true })!, doc, dots, prep);
  return canvas;
}

// --------------------------------------------------------------- ESC/POS ----

/** Canvas -> a series of "GS v 0" raster commands (sent in bands so small printer buffers cope). */
export function canvasToRaster(canvas: HTMLCanvasElement, band = 128): Uint8Array {
  const W = canvas.width, H = canvas.height;
  const data = canvas.getContext("2d")!.getImageData(0, 0, W, H).data;
  const wb = Math.ceil(W / 8);
  const parts: Uint8Array[] = [];
  for (let y0 = 0; y0 < H; y0 += band) {
    const h = Math.min(band, H - y0);
    const buf = new Uint8Array(8 + wb * h);
    buf.set([GS, 0x76, 0x30, 0x00, wb & 0xff, (wb >> 8) & 0xff, h & 0xff, (h >> 8) & 0xff]);
    let o = 8;
    for (let y = 0; y < h; y++) {
      for (let xb = 0; xb < wb; xb++) {
        let byte = 0;
        for (let bit = 0; bit < 8; bit++) {
          const x = xb * 8 + bit;
          if (x >= W) continue;
          const i = ((y0 + y) * W + x) * 4;
          const lum = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
          if (lum < THRESHOLD) byte |= 0x80 >> bit;
        }
        buf[o++] = byte;
      }
    }
    parts.push(buf);
  }
  const total = parts.reduce((a, p) => a + p.byteLength, 0);
  const out = new Uint8Array(total);
  let off = 0;
  for (const p of parts) { out.set(p, off); off += p.byteLength; }
  return out;
}

/** Full print job: init + image + feed + cut. */
export async function encodeRasterEscPos(doc: TicketDoc, dots: number): Promise<Uint8Array> {
  const canvas = await renderTicketCanvas(doc, dots);
  const img = canvasToRaster(canvas);
  const head = new Uint8Array([ESC, 0x40, ESC, 0x61, 0x00]);      // init, align left
  const tail = new Uint8Array([ESC, 0x64, 0x04, GS, 0x56, 0x00]); // feed 4 lines, cut
  const out = new Uint8Array(head.length + img.length + tail.length);
  out.set(head, 0); out.set(img, head.length); out.set(tail, head.length + img.length);
  return out;
                         }
