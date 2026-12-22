// Receipt settings: paper width, feed and the footer text.
export interface ReceiptSettings {
  widthMm: 58 | 80;
  feedLines: number;
  footer: string;
}

export const DEFAULT_RECEIPT_SETTINGS: ReceiptSettings = {
  widthMm: 80,
  feedLines: 3,
  footer: "Thank you",
};

export function receiptWidthChars(settings: ReceiptSettings): number {
  return settings.widthMm === 58 ? 32 : 48;
}
