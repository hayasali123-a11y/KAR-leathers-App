export type PageKey =
  | "dashboard"
  | "lots"
  | "soaking"
  | "batches"
  | "day-report"
  | "process-sheets"
  | "receipts"
  | "issues"
  | "stock"
  | "fifo"
  | "shortages"
  | "usage"
  | "form12"
  | "attendance"
  | "payroll"
  | "form15"
  | "form25"
  | "factory-settings"
  | "masters"
  | "backup";

export type NavItem = { key: PageKey; label: string; short: string };
export type NavGroup = { title: string; items: NavItem[] };

export const NAV: NavGroup[] = [
  {
    title: "Tannery",
    items: [
      { key: "dashboard", label: "Dashboard", short: "Dashboard" },
      { key: "lots", label: "Lot Register", short: "Lot Register" },
      { key: "soaking", label: "Soaking Log", short: "Soaking Log" },
      { key: "batches", label: "Batch Entry (Part 2 Log)", short: "Batch Entry" },
      { key: "day-report", label: "Day Report & Part 2 Day Sheet", short: "Day Report" },
      { key: "process-sheets", label: "Process Sheets", short: "Process Sheets" },
      { key: "receipts", label: "Chemical Receipts", short: "Receipts" },
      { key: "issues", label: "Manual Issues", short: "Manual Issues" },
      { key: "stock", label: "Stock Ledger", short: "Stock Ledger" },
      { key: "fifo", label: "FIFO Batch Register", short: "FIFO Register" },
      { key: "shortages", label: "Stock Shortage", short: "Shortages" },
      { key: "usage", label: "Chemical Usage Summary", short: "Usage Summary" },
    ],
  },
  {
    title: "Factories Act (TN)",
    items: [
      { key: "form12", label: "Form 12 – Workers", short: "Form 12" },
      { key: "attendance", label: "Attendance", short: "Attendance" },
      { key: "payroll", label: "Payroll", short: "Payroll" },
      { key: "form15", label: "Form 15 – Leave with Wages", short: "Form 15" },
      { key: "form25", label: "Form 25 – Muster Roll", short: "Form 25" },
      { key: "factory-settings", label: "Factory Settings", short: "Factory Settings" },
    ],
  },
  {
    title: "Settings / Masters",
    items: [
      { key: "masters", label: "Tannery Masters", short: "Masters" },
      { key: "backup", label: "Backup & Admin", short: "Backup" },
    ],
  },
];

export const ALL_PAGES = NAV.flatMap((g) => g.items.map((i) => i.key));
export const isPageKey = (p: string): p is PageKey => (ALL_PAGES as string[]).includes(p);
