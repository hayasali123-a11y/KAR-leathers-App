/**
 * Print template.
 *
 * Controls what appears on a printed invoice/token and in which order.
 * Templates are plain JSON so a shop can export one, edit or duplicate it and
 * import it back (or share it to another device).
 */
export type PrintTemplate = {
  name: string;
  /** header */
  logo: boolean;
  headerLines: string[];
  /** invoice meta */
  showBillNo: boolean;
  showDate: boolean;
  showCustomer: boolean;
  showPhone: boolean;
  showTown: boolean;
  /** body */
  showItemTable: boolean;
  showItemCount: boolean;
  showSubtotal: boolean;
  showDiscount: boolean;
  showPayment: boolean;
  showQr: boolean;
  /** footer */
  footerLines: string[];
};

export const DEFAULT_TEMPLATE: PrintTemplate = {
  name: "Standard invoice",
  logo: true,
  headerLines: [],
  showBillNo: true,
  showDate: true,
  showCustomer: true,
  showPhone: true,
  showTown: true,
  showItemTable: true,
  showItemCount: true,
  showSubtotal: true,
  showDiscount: true,
  showPayment: true,
  showQr: true,
  footerLines: [],
};

export const TEMPLATE_KEY = "cds.print.template.v1";

export function getTemplate(): PrintTemplate {
  if (typeof window === "undefined") return { ...DEFAULT_TEMPLATE };
  try {
    const raw = window.localStorage.getItem(TEMPLATE_KEY);
    if (!raw) return { ...DEFAULT_TEMPLATE };
    return normalizeTemplate(JSON.parse(raw));
  } catch { return { ...DEFAULT_TEMPLATE }; }
}

export function saveTemplate(t: Partial<PrintTemplate>): PrintTemplate {
  const next = normalizeTemplate({ ...getTemplate(), ...t });
  try { window.localStorage.setItem(TEMPLATE_KEY, JSON.stringify(next)); } catch { /* ignore */ }
  return next;
}

/** Accept any imported JSON and coerce it into a valid template. */
export function normalizeTemplate(raw: any): PrintTemplate {
  const t = { ...DEFAULT_TEMPLATE, ...(raw && typeof raw === "object" ? raw : {}) } as PrintTemplate;
  return {
    ...t,
    name: String(t.name || DEFAULT_TEMPLATE.name).slice(0, 60),
    headerLines: Array.isArray(t.headerLines) ? t.headerLines.map(String).slice(0, 6) : [],
    footerLines: Array.isArray(t.footerLines) ? t.footerLines.map(String).slice(0, 6) : [],
  };
}
