// Receipt template: the lines printed for a sale.
export interface ReceiptLine {
  label: string;
  value: string;
}

export interface ReceiptData {
  shopName: string;
  tokenNo: string;
  date: string;
  lines: ReceiptLine[];
  total: string;
  payment: string;
}

export function receiptLines(data: ReceiptData, widthChars = 48): string[] {
  const head = data.shopName;
  const meta = `${data.tokenNo}  ${data.date}`;
  const body = data.lines.map((line) => `${line.label}: ${line.value}`);
  const footer = `${data.total}  (${data.payment})`;
  return [head, "".repeat(Math.max(0, widthChars - head.length)), meta, ...body, "".repeat(Math.max(0, widthChars - footer.length)), footer];
}
