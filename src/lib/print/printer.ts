// ESC/POS helper for the 58 mm and 80 mm thermal printers.
export interface PrinterOptions {
  widthMm: 58 | 80;
  feedLines: number;
}

export const DEFAULT_PRINTER_OPTIONS: PrinterOptions = { widthMm: 80, feedLines: 3 };

export function cutFeed(options: PrinterOptions = DEFAULT_PRINTER_OPTIONS): number {
  return options.feedLines;
}

/** ESC/POS cut command. */
export function cutCommand(): number[] {
  return [0x1d, 0x56, 0x00, 0x10];
}
