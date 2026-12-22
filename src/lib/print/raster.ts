// Raster printing: turning an image into the printer's bitmap command.
export interface RasterOptions {
  targetWidthPx: number;
}

export function planRaster(widthPx: number, options: RasterOptions): number {
  return Math.ceil(Math.min(widthPx, options.targetWidthPx) / 8);
}
