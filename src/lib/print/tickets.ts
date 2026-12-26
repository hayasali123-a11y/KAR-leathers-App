import type { Line, TicketDoc } from "./printer";
import { money, shortDate } from "@/lib/format";
import { getReceiptSettings, upiPayload } from "./receipt-settings";
import { getTemplate, type PrintTemplate } from "./template";

function header(sub: string, tpl: PrintTemplate): Line[] {
  const r = getReceiptSettings();
  return [
    ...(r.showLogo && tpl.logo ? [{ t: "logo" as const }] : []),
    { t: "title", text: r.shopName || "CDS CHISTY" },
    ...(r.addressLine ? [{ t: "sub" as const, text: r.addressLine }] : []),
    ...(r.phone ? [{ t: "sub" as const, text: r.phone }] : []),
    ...tpl.headerLines.filter(Boolean).map((text) => ({ t: "sub" as const, text })),
    { t: "sub", text: sub },
  ];
}

export function tokenTicket(t: {
  token_no: string; created_at: string; customer_name?: string | null;
  customer_phone?: string | null; place?: string | null; town?: string | null;
  service?: string | null; amount?: number | string | null;
  quantity?: number | string | null;
  payment_method?: string | null;
}): TicketDoc {
  const tpl = getTemplate();
  const method = String(t.payment_method || "").toLowerCase();
  const wantsQr = method === "upi" || method === "other";
  const pay = tpl.showQr && wantsQr ? upiPayload(Number(t.amount) || 0, t.service ?? "Token") : null;
  return {
    title: t.token_no,
    lines: [
      ...header(shortDate(t.created_at), tpl),
      { t: "feed" },
      { t: "big", text: t.token_no },
      { t: "sep" },
      // Token slips always carry the customer name/phone — the counter needs
      // to call out the name, independent of the invoice template switches.
      ...(t.customer_name ? [{ t: "text" as const, text: t.customer_name, align: "center" as const, bold: true }] : []),
      ...(t.customer_phone ? [{ t: "text" as const, text: t.customer_phone, align: "center" as const }] : []),
      ...((t.place || t.town) && tpl.showTown
        ? [{ t: "text" as const, text: [t.place, t.town].filter(Boolean).join(", "), align: "center" as const }]
        : []),
      ...(t.service ? [{ t: "kv" as const, k: "Service", v: t.service }] : []),
      ...(Number(t.quantity) > 1 ? [{ t: "kv" as const, k: "Qty", v: String(t.quantity) }] : []),
      { t: "total", k: "AMOUNT", v: money(Number(t.amount) || 0) },
      ...(t.payment_method ? [{ t: "kv" as const, k: "Paid via", v: t.payment_method.toUpperCase(), bold: true }] : []),
      ...(pay
        ? ([
            { t: "sep" as const },
            { t: "qr" as const, data: pay, caption: getReceiptSettings().qrCaption || "Scan to pay via UPI" },
          ] as Line[])
        : []),
      { t: "sep" },
      { t: "text", text: getReceiptSettings().footerNote || "Thank you!", align: "center", bold: true },
    ],
  };
}


/** Short human-friendly bill number (prefix/format configurable in Settings). */
export function billNo(id?: string | null, createdAt?: string) {
  const r = getReceiptSettings();
  const d = createdAt ? new Date(createdAt) : new Date();
  const day = `${String(d.getFullYear()).slice(2)}${String(d.getMonth() + 1).padStart(2, "0")}${String(d.getDate()).padStart(2, "0")}`;
  const tail = (id ?? "").replace(/-/g, "").slice(-4).toUpperCase() || "0001";
  const prefix = (r.invoicePrefix || "INV").trim();
  return [prefix, r.invoiceIncludeDate ? day : null, tail].filter(Boolean).join("-");
}

export function saleReceipt(sale: {
  id?: string | null; created_at: string; customer_name?: string | null; customer_phone?: string | null;
  place?: string | null; town?: string | null; payment_method: string;
  payment_status?: string | null; amount_paid?: number | string | null;
  subtotal: number; discount: number; total: number;
}, lines: { name: string; quantity: number; unit_price: number }[], opts?: { copyLabel?: string; template?: PrintTemplate }): TicketDoc {
  const r = getReceiptSettings();
  const tpl = opts?.template ?? getTemplate();
  // A payment QR is only useful when the customer pays digitally - never on cash / card bills.
  const method = String(sale.payment_method || "").toLowerCase();
  const isCredit = method === "credit";
  const paidNow = isCredit ? Math.min(Number(sale.total) || 0, Number(sale.amount_paid ?? 0) || 0) : Number(sale.total) || 0;
  const balanceDue = Math.max(0, (Number(sale.total) || 0) - paidNow);
  const wantsQr = method === "upi" || method === "other";
  const pay = tpl.showQr && wantsQr ? upiPayload(sale.total, `${r.shopName} bill`) : null;
  const qty = lines.reduce((a, l) => a + l.quantity, 0);
  const where = [sale.place, sale.town].filter(Boolean).join(", ");
  return {
    title: "Invoice",
    lines: [
      ...header(r.invoiceTitle || "TAX INVOICE", tpl),
      { t: "rule" },
      ...(tpl.showBillNo ? [{ t: "kv" as const, k: "Bill no", v: billNo(sale.id, sale.created_at) }] : []),
      ...(tpl.showDate ? [{ t: "kv" as const, k: "Date", v: shortDate(sale.created_at) }] : []),
      ...(tpl.showCustomer ? [{ t: "kv" as const, k: "Customer", v: sale.customer_name || "Walk-in" }] : []),
      ...(tpl.showPhone && sale.customer_phone ? [{ t: "kv" as const, k: "Phone", v: sale.customer_phone }] : []),
      ...(tpl.showTown && where ? [{ t: "kv" as const, k: "Town", v: where }] : []),
      { t: "sep" },
      ...(tpl.showItemTable
        ? ([
            { t: "cols" as const },
            ...lines.map((l) => ({
              t: "item" as const,
              name: l.name,
              qty: String(l.quantity),
              rate: money(l.unit_price),
              amount: money(l.quantity * l.unit_price),
            })),
            { t: "sep" as const },
          ] as Line[])
        : []),
      ...(tpl.showSubtotal
        ? [{ t: "kv" as const, k: tpl.showItemCount ? `Items (${lines.length} / ${qty} qty)` : "Subtotal", v: money(sale.subtotal) }]
        : []),
      ...(tpl.showDiscount && sale.discount > 0 ? [{ t: "kv" as const, k: "Discount", v: `- ${money(sale.discount)}` }] : []),
      { t: "total", k: "TOTAL", v: money(sale.total) },
      ...(tpl.showPayment ? [{ t: "kv" as const, k: "Paid via", v: isCredit ? "CREDIT (PAY LATER)" : sale.payment_method.toUpperCase(), bold: true }] : []),
      ...(isCredit
        ? ([
            ...(paidNow > 0 ? [{ t: "kv" as const, k: "Paid", v: money(paidNow) }] : []),
            { t: "kv" as const, k: "Balance due", v: money(balanceDue), bold: true },
          ] as Line[])
        : []),
      ...(tpl.showDiscount && sale.discount > 0 ? [{ t: "text" as const, text: `You saved ${money(sale.discount)}`, align: "center" as const }] : []),
      ...(pay
        ? ([
            { t: "sep" as const },
            { t: "qr" as const, data: pay, caption: r.qrCaption || "Scan to pay via UPI" },
          ] as Line[])
        : []),
      { t: "sep" },
      { t: "text", text: r.footerNote || "Thank you!", align: "center", bold: true },
      ...tpl.footerLines.filter(Boolean).map((text) => ({ t: "sub" as const, text })),
      ...(opts?.copyLabel ? [{ t: "sub" as const, text: opts.copyLabel }] : []),
    ],
  };
}

/** Sample invoice used by the template preview in Settings. */
export function sampleReceipt(template?: PrintTemplate): TicketDoc {
  return saleReceipt(
    {
      id: "0000-0000-0000-00a1b2c3",
      created_at: new Date().toISOString(),
      customer_name: "Sample Customer",
      customer_phone: "9876543210",
      place: "Main Road",
      town: "Vaniyambadi",
      payment_method: "upi",
      subtotal: 480,
      discount: 30,
      total: 450,
    },
    [
      { name: "Consulting", quantity: 1, unit_price: 100 },
      { name: "Water bottle (1 L)", quantity: 2, unit_price: 40 },
      { name: "Herbal syrup 200ml", quantity: 3, unit_price: 100 },
    ],
    { template },
  );
}