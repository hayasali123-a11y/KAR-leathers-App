/** Editable receipt / print layout settings (admin-managed, shared to all devices). */
export type ReceiptSettings = {
  shopName: string;
  addressLine: string;
  phone: string;
  footerNote: string;
  showLogo: boolean;
  /** UPI payment QR on POS invoices */
  showPayQr: boolean;
  upiId: string;
  upiName: string;
  qrCaption: string;
  /** invoice numbering */
  invoicePrefix: string;
  invoiceIncludeDate: boolean;
  invoiceTitle: string;
};

const KEY = "cds.receipt.settings.v1";

export const DEFAULT_RECEIPT: ReceiptSettings = {
  shopName: "CDS CHISTY",
  addressLine: "Chisthiya Dawa Shala",
  phone: "",
  footerNote: "Thank you!",
  showLogo: true,
  showPayQr: true,
  upiId: "",
  upiName: "CDS CHISTY",
  qrCaption: "Scan to pay",
  invoicePrefix: "INV",
  invoiceIncludeDate: true,
  invoiceTitle: "TAX INVOICE",
};

export function getReceiptSettings(): ReceiptSettings {
  if (typeof window === "undefined") return { ...DEFAULT_RECEIPT };
  try {
    const raw = window.localStorage.getItem(KEY);
    if (!raw) return { ...DEFAULT_RECEIPT };
    return { ...DEFAULT_RECEIPT, ...(JSON.parse(raw) as Partial<ReceiptSettings>) };
  } catch { return { ...DEFAULT_RECEIPT }; }
}

export function saveReceiptSettings(s: Partial<ReceiptSettings>) {
  const next = { ...getReceiptSettings(), ...s };
  try { window.localStorage.setItem(KEY, JSON.stringify(next)); } catch { /* ignore */ }
  return next;
}

/** Build a UPI deep link usable as QR payload. */
export function upiPayload(amount: number, note?: string): string | null {
  const s = getReceiptSettings();
  const pa = s.upiId.trim();
  if (!s.showPayQr || !pa) return null;
  const params = new URLSearchParams({
    pa,
    pn: s.upiName.trim() || s.shopName,
    cu: "INR",
  });
  if (amount > 0) params.set("am", amount.toFixed(2));
  if (note) params.set("tn", note.slice(0, 40));
  return `upi://pay?${params.toString()}`;
}
